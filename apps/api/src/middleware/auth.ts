import { and, eq, isNull } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { apiKeys, tripMembers, trips, users } from "../db/schema";
import { sha256Hex } from "../lib/crypto";
import { forbidden, notFound, unauthorized } from "../lib/errors";
import { verifyAccessToken } from "../lib/jwt";
import type { AppContext, AppDeps, AppEnv, AuthUser, TripMembership } from "../lib/openapi";

export const ACCESS_COOKIE_NAME = "meridian_access";
export const REFRESH_COOKIE_NAME = "meridian_refresh";

const ROLE_RANK: Record<"viewer" | "editor" | "owner", number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

export function extractBearerOrCookieToken(c: AppContext): string | null {
  const authHeader = c.req.header("authorization");
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  const cookieToken = getCookie(c, ACCESS_COOKIE_NAME);
  return cookieToken?.trim() || null;
}

export async function authenticateToken(deps: AppDeps, rawToken: string): Promise<AuthUser | null> {
  const now = new Date().toISOString();

  if (rawToken.startsWith("mrd_")) {
    const keyHash = sha256Hex(rawToken);
    const rows = await deps.db
      .select({
        keyId: apiKeys.id,
        expiresAt: apiKeys.expiresAt,
        userId: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        instanceRole: users.instanceRole,
        homeCurrency: users.homeCurrency,
      })
      .from(apiKeys)
      .innerJoin(users, eq(apiKeys.userId, users.id))
      .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (row.expiresAt && row.expiresAt <= now) return null;

    await deps.db.update(apiKeys).set({ lastUsedAt: now }).where(eq(apiKeys.id, row.keyId));

    return {
      id: row.userId,
      email: row.email,
      name: row.name,
      avatarUrl: row.avatarUrl,
      instanceRole: row.instanceRole,
      homeCurrency: row.homeCurrency,
    };
  }

  try {
    const claims = await verifyAccessToken(rawToken, deps.config.JWT_SECRET);
    const rows = await deps.db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        instanceRole: users.instanceRole,
        homeCurrency: users.homeCurrency,
      })
      .from(users)
      .where(eq(users.id, claims.sub))
      .limit(1);

    const user = rows[0];
    if (!user) return null;
    return user;
  } catch {
    return null;
  }
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const deps = c.get("deps");
  const token = extractBearerOrCookieToken(c);
  if (!token) {
    throw unauthorized("Authentication required");
  }
  const user = await authenticateToken(deps, token);
  if (!user) {
    throw unauthorized("Invalid or expired credentials");
  }
  c.set("user", user);
  await next();
};

export const optionalAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const deps = c.get("deps");
  const token = extractBearerOrCookieToken(c);
  if (token) {
    const user = await authenticateToken(deps, token);
    if (user) {
      c.set("user", user);
    }
  }
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get("user");
  if (!user) {
    throw unauthorized("Authentication required");
  }
  if (user.instanceRole !== "admin") {
    throw forbidden("Administrator privileges required");
  }
  await next();
};

export async function assertTripRole(
  c: AppContext,
  tripId: string,
  minRole: "viewer" | "editor" | "owner",
): Promise<TripMembership> {
  const user = c.get("user");
  if (!user) {
    throw unauthorized("Authentication required");
  }

  const deps = c.get("deps");
  const tripRows = await deps.db
    .select({ id: trips.id })
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  if (!tripRows[0]) {
    throw notFound("Trip not found");
  }

  const membershipRows = await deps.db
    .select({
      tripId: tripMembers.tripId,
      userId: tripMembers.userId,
      role: tripMembers.role,
    })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, user.id)))
    .limit(1);

  const membership = membershipRows[0];
  if (!membership) {
    throw forbidden("You do not have access to this trip");
  }

  if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
    throw forbidden(`Requires ${minRole} role on this trip`);
  }

  c.set("tripMembership", membership);
  return membership;
}

export function requireTripRole(minRole: "viewer" | "editor" | "owner"): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const tripId = c.req.param("tripId");
    if (!tripId) {
      throw notFound("Trip ID missing");
    }
    await assertTripRole(c, tripId, minRole);
    await next();
  };
}
