import { randomUUID } from "node:crypto";
import type { OpenAPIHono } from "@hono/zod-openapi";
import { createApp } from "../src/app";
import { type AppConfig, loadConfig } from "../src/config/env";
import { type AppDatabase, createDatabase, runMigrations } from "../src/db/client";
import { tripMembers, trips } from "../src/db/schema";
import type { AppDeps, AppEnv, FetchLike } from "../src/lib/openapi";
import { MemoryStorageDriver } from "../src/lib/storage";
import { RealtimeHub } from "../src/realtime/hub";

export interface TestContext {
  app: OpenAPIHono<AppEnv>;
  deps: AppDeps;
  db: AppDatabase;
  config: AppConfig;
  storage: MemoryStorageDriver;
  realtime: RealtimeHub;
  close: () => void;
  registerUser: (input?: {
    email?: string;
    name?: string;
    password?: string;
    homeCurrency?: string;
  }) => Promise<{
    user: {
      id: string;
      email: string;
      name: string;
      instanceRole: "admin" | "user";
      homeCurrency: string;
    };
    accessToken: string;
    refreshToken: string;
  }>;
  authHeaders: (token: string, extra?: Record<string, string>) => Record<string, string>;
  createSampleTrip: (
    ownerId: string,
    overrides?: Partial<typeof trips.$inferInsert>,
  ) => Promise<typeof trips.$inferSelect>;
}

export interface TestContextOptions {
  env?: Record<string, string | undefined>;
  fetchFn?: FetchLike;
  extraRouters?: OpenAPIHono<AppEnv>[];
}

export function createTestContext(options: TestContextOptions = {}): TestContext {
  const config = loadConfig({
    NODE_ENV: "test",
    DATABASE_PATH: ":memory:",
    RATE_LIMIT_ENABLED: "false",
    STORAGE_DRIVER: "local",
    JWT_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    ...options.env,
  });

  const handle = createDatabase(config.DATABASE_PATH);
  runMigrations(handle.db);

  const storage = new MemoryStorageDriver();
  const realtime = new RealtimeHub();
  const fetchFn: FetchLike =
    options.fetchFn ??
    (async () => {
      throw new Error("Unexpected network fetch in offline test");
    });

  const deps: AppDeps = {
    db: handle.db,
    config,
    storage,
    realtime,
    fetchFn,
  };

  const app = createApp(deps, { extraRouters: options.extraRouters });

  let userSeq = 0;

  async function registerUser(input?: {
    email?: string;
    name?: string;
    password?: string;
    homeCurrency?: string;
  }) {
    userSeq += 1;
    const email = input?.email ?? `traveler${userSeq}@example.com`;
    const name = input?.name ?? `Traveler ${userSeq}`;
    const password = input?.password ?? "Password123!";
    const res = await app.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        name,
        password,
        homeCurrency: input?.homeCurrency,
      }),
    });
    if (res.status !== 201) {
      throw new Error(`registerUser failed (${res.status}): ${await res.text()}`);
    }
    return (await res.json()) as {
      user: {
        id: string;
        email: string;
        name: string;
        instanceRole: "admin" | "user";
        homeCurrency: string;
      };
      accessToken: string;
      refreshToken: string;
    };
  }

  function authHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      ...extra,
    };
  }

  async function createSampleTrip(
    ownerId: string,
    overrides: Partial<typeof trips.$inferInsert> = {},
  ) {
    const now = new Date().toISOString();
    const tripId = overrides.id ?? randomUUID();
    const row: typeof trips.$inferInsert = {
      id: tripId,
      ownerId,
      title: "Lisbon Autumn Escape",
      subtitle: "Tiles, tram rides, and coastal pasteis",
      destination: "Lisbon, Portugal",
      startDate: "2026-10-10",
      endDate: "2026-10-13",
      timezone: "Europe/Lisbon",
      currency: "EUR",
      coverImageUrl: null,
      centerLat: 38.7223,
      centerLng: -9.1393,
      defaultZoom: 12,
      budgetCents: 150000,
      visibility: "private",
      shareToken: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };

    await handle.db.insert(trips).values(row);
    await handle.db.insert(tripMembers).values({
      id: randomUUID(),
      tripId,
      userId: ownerId,
      role: "owner",
      joinedAt: now,
    });

    return row as typeof trips.$inferSelect;
  }

  return {
    app,
    deps,
    db: handle.db,
    config,
    storage,
    realtime,
    close: handle.close,
    registerUser,
    authHeaders,
    createSampleTrip,
  };
}
