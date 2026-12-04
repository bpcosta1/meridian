import { randomUUID } from "node:crypto";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { apiKeys, refreshTokens, users } from "../../db/schema";
import { generateOpaqueToken, hashPassword, sha256Hex, verifyPassword } from "../../lib/crypto";
import { conflict, forbidden, notFound, unauthorized } from "../../lib/errors";
import { signAccessToken } from "../../lib/jwt";
import type { AppDeps } from "../../lib/openapi";
import { getEffectiveInstanceSettings } from "../health";

const ACCESS_TTL_SECONDS = 900; // 15 minutes
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface SerializedUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  instanceRole: "admin" | "user";
  homeCurrency: string;
  preferences: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export function serializeUser(row: typeof users.$inferSelect): SerializedUser {
  let preferences: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(row.preferencesJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      preferences = parsed as Record<string, unknown>;
    }
  } catch {
    preferences = {};
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatarUrl,
    instanceRole: row.instanceRole,
    homeCurrency: row.homeCurrency,
    preferences,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function issueSession(
  deps: AppDeps,
  userRow: typeof users.$inferSelect,
  deviceName?: string,
) {
  const { token: accessToken, expiresAt } = await signAccessToken(
    {
      sub: userRow.id,
      email: userRow.email,
      role: userRow.instanceRole,
    },
    deps.config.JWT_SECRET,
    ACCESS_TTL_SECONDS,
  );

  const rawRefresh = generateOpaqueToken(32);
  const now = new Date();
  const refreshExpiresAt = new Date(now.getTime() + REFRESH_TTL_MS).toISOString();

  await deps.db.insert(refreshTokens).values({
    id: randomUUID(),
    userId: userRow.id,
    tokenHash: sha256Hex(rawRefresh),
    deviceName: deviceName ?? null,
    expiresAt: refreshExpiresAt,
    revokedAt: null,
    createdAt: now.toISOString(),
  });

  return {
    user: serializeUser(userRow),
    accessToken,
    refreshToken: rawRefresh,
    expiresAt,
  };
}

export async function registerUserAccount(
  deps: AppDeps,
  input: {
    email: string;
    name: string;
    password: string;
    homeCurrency?: string;
    deviceName?: string;
  },
) {
  const settings = await getEffectiveInstanceSettings(deps.db, deps.config);
  if (!settings.registrationEnabled) {
    throw forbidden("Registration is disabled on this instance", "REGISTRATION_DISABLED");
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await deps.db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing[0]) {
    throw conflict("An account with this email already exists", "EMAIL_EXISTS");
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date().toISOString();

  const totalUsersRes = await deps.db.select({ value: count() }).from(users);
  const totalUsers = totalUsersRes[0]?.value ?? 0;
  const instanceRole =
    deps.config.DEPLOYMENT_MODE === "self-hosted" && totalUsers === 0 ? "admin" : "user";

  const userId = randomUUID();
  const newUser: typeof users.$inferInsert = {
    id: userId,
    email: normalizedEmail,
    name: input.name.trim(),
    avatarUrl: null,
    passwordHash,
    instanceRole,
    homeCurrency: input.homeCurrency ?? "USD",
    preferencesJson: "{}",
    createdAt: now,
    updatedAt: now,
  };

  await deps.db.insert(users).values(newUser);
  const inserted = await deps.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!inserted[0]) {
    throw new Error("Failed to load newly created user");
  }
  return issueSession(deps, inserted[0], input.deviceName);
}

export async function loginUserAccount(
  deps: AppDeps,
  input: { email: string; password: string; deviceName?: string },
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const rows = await deps.db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
  const userRow = rows[0];
  if (!userRow) {
    throw unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const valid = await verifyPassword(input.password, userRow.passwordHash);
  if (!valid) {
    throw unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }

  return issueSession(deps, userRow, input.deviceName);
}

export async function rotateRefreshToken(
  deps: AppDeps,
  rawRefreshToken: string,
  deviceName?: string,
) {
  const tokenHash = sha256Hex(rawRefreshToken);
  const now = new Date().toISOString();

  const rows = await deps.db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);

  const tokenRow = rows[0];
  if (!tokenRow) {
    throw unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  // Reuse detection: if a previously rotated/revoked token is replayed, revoke all user sessions
  if (tokenRow.revokedAt !== null) {
    await deps.db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, tokenRow.userId), isNull(refreshTokens.revokedAt)));
    throw unauthorized(
      "Refresh token reuse detected; all sessions revoked",
      "TOKEN_REUSE_DETECTED",
    );
  }

  if (tokenRow.expiresAt <= now) {
    throw unauthorized("Refresh token has expired", "REFRESH_TOKEN_EXPIRED");
  }

  await deps.db
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(eq(refreshTokens.id, tokenRow.id));

  const userRows = await deps.db.select().from(users).where(eq(users.id, tokenRow.userId)).limit(1);
  const userRow = userRows[0];
  if (!userRow) {
    throw unauthorized("User account no longer exists", "INVALID_REFRESH_TOKEN");
  }

  return issueSession(deps, userRow, deviceName ?? tokenRow.deviceName ?? undefined);
}

export async function revokeRefreshToken(deps: AppDeps, rawRefreshToken?: string): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = sha256Hex(rawRefreshToken);
  const now = new Date().toISOString();
  await deps.db
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
}

export async function getUserProfile(deps: AppDeps, userId: string): Promise<SerializedUser> {
  const rows = await deps.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!rows[0]) {
    throw notFound("User not found");
  }
  return serializeUser(rows[0]);
}

export async function updateUserProfile(
  deps: AppDeps,
  userId: string,
  input: {
    name?: string;
    avatarUrl?: string | null;
    homeCurrency?: string;
    preferences?: Record<string, unknown>;
  },
): Promise<SerializedUser> {
  const now = new Date().toISOString();
  const updates: Partial<typeof users.$inferInsert> = { updatedAt: now };

  if (input.name !== undefined) updates.name = input.name;
  if (input.avatarUrl !== undefined) updates.avatarUrl = input.avatarUrl;
  if (input.homeCurrency !== undefined) updates.homeCurrency = input.homeCurrency;
  if (input.preferences !== undefined) {
    updates.preferencesJson = JSON.stringify(input.preferences);
  }

  await deps.db.update(users).set(updates).where(eq(users.id, userId));
  return getUserProfile(deps, userId);
}

export async function changeUserPassword(
  deps: AppDeps,
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const rows = await deps.db.select().from(users).where(eq(users.id, userId)).limit(1);
  const userRow = rows[0];
  if (!userRow) {
    throw notFound("User not found");
  }

  const matches = await verifyPassword(currentPassword, userRow.passwordHash);
  if (!matches) {
    throw unauthorized("Current password is incorrect", "INVALID_CREDENTIALS");
  }

  const newHash = await hashPassword(newPassword);
  const now = new Date().toISOString();

  await deps.db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash: newHash, updatedAt: now })
      .where(eq(users.id, userId));
    await tx
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  });
}

export async function listUserApiKeys(deps: AppDeps, userId: string) {
  const rows = await deps.db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      lastUsedAt: apiKeys.lastUsedAt,
      expiresAt: apiKeys.expiresAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .orderBy(desc(apiKeys.createdAt));
  return rows;
}

export async function createUserApiKey(
  deps: AppDeps,
  userId: string,
  input: { name: string; expiresInDays?: number },
) {
  const rawToken = `mrd_${generateOpaqueToken(32)}`;
  const keyPrefix = rawToken.slice(0, 12);
  const keyHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = input.expiresInDays
    ? new Date(now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const id = randomUUID();
  const createdAt = now.toISOString();

  await deps.db.insert(apiKeys).values({
    id,
    userId,
    name: input.name,
    keyPrefix,
    keyHash,
    lastUsedAt: null,
    expiresAt,
    revokedAt: null,
    createdAt,
  });

  return {
    apiKey: {
      id,
      name: input.name,
      keyPrefix,
      lastUsedAt: null,
      expiresAt,
      createdAt,
    },
    token: rawToken,
  };
}

export async function revokeUserApiKey(
  deps: AppDeps,
  userId: string,
  keyId: string,
): Promise<void> {
  const rows = await deps.db
    .select({ id: apiKeys.id })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .limit(1);

  if (!rows[0]) {
    throw notFound("API key not found");
  }

  await deps.db
    .update(apiKeys)
    .set({ revokedAt: new Date().toISOString() })
    .where(eq(apiKeys.id, keyId));
}
