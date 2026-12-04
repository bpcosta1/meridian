import { afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { websocket } from "../src/app";
import { tripMembers } from "../src/db/schema";
import { createTestContext, type TestContext } from "./helpers";

const contexts: TestContext[] = [];

function makeContext(env?: Record<string, string | undefined>): TestContext {
  const ctx = createTestContext({ env });
  contexts.push(ctx);
  return ctx;
}

afterEach(() => {
  while (contexts.length > 0) {
    contexts.pop()?.close();
  }
});

interface WsEventFrame {
  type: string;
  tripId?: string;
  actorId?: string;
  payload?: Record<string, unknown>;
}

function connectWs(url: string): Promise<{
  ws: WebSocket;
  events: WsEventFrame[];
  waitForEvent: (
    predicate: (evt: WsEventFrame) => boolean,
    timeoutMs?: number,
  ) => Promise<WsEventFrame>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const events: WsEventFrame[] = [];
    const waiters: Array<{
      predicate: (evt: WsEventFrame) => boolean;
      resolve: (evt: WsEventFrame) => void;
    }> = [];

    const waitForEvent = (
      predicate: (evt: WsEventFrame) => boolean,
      timeoutMs = 3000,
    ): Promise<WsEventFrame> => {
      const existing = events.find(predicate);
      if (existing) {
        return Promise.resolve(existing);
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          rej(
            new Error(`Timed out waiting for WebSocket event. Received: ${JSON.stringify(events)}`),
          );
        }, timeoutMs);
        waiters.push({
          predicate,
          resolve: (evt) => {
            clearTimeout(timer);
            res(evt);
          },
        });
      });
    };

    ws.addEventListener("message", (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as WsEventFrame;
        events.push(parsed);
        for (let i = waiters.length - 1; i >= 0; i -= 1) {
          const waiter = waiters[i];
          if (waiter?.predicate(parsed)) {
            waiters.splice(i, 1);
            waiter.resolve(parsed);
          }
        }
      } catch {
        // Ignore non-JSON frames in test harness.
      }
    });

    ws.addEventListener("open", () => {
      resolve({ ws, events, waitForEvent });
    });

    ws.addEventListener("error", () => {
      reject(new Error(`WebSocket failed to open for ${url}`));
    });
  });
}

describe("Auth lifecycle, admin controls, API keys, and WebSocket realtime", () => {
  test("first user becomes admin, web cookies work, and registration toggle restricts new signups", async () => {
    const ctx = makeContext({ DEPLOYMENT_MODE: "self-hosted" });

    const reg1 = await ctx.app.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Type": "web" },
      body: JSON.stringify({
        email: "admin@meridian.local",
        name: "Admin User",
        password: "Password123!",
        homeCurrency: "EUR",
      }),
    });
    expect(reg1.status).toBe(201);
    const setCookieHeader = reg1.headers.get("set-cookie") ?? "";
    expect(setCookieHeader).toContain("meridian_access=");
    expect(setCookieHeader).toContain("meridian_refresh=");

    const body1 = (await reg1.json()) as {
      user: { id: string; instanceRole: string; homeCurrency: string };
      accessToken: string;
      refreshToken: string;
    };
    expect(body1.user.instanceRole).toBe("admin");
    expect(body1.user.homeCurrency).toBe("EUR");

    // Cookie-based GET /me works without Authorization header.
    const cookieMeRes = await ctx.app.request("/api/v1/auth/me", {
      headers: { Cookie: `meridian_access=${body1.accessToken}` },
    });
    expect(cookieMeRes.status).toBe(200);

    // Second user gets standard role.
    const user2 = await ctx.registerUser({
      email: "member@meridian.local",
      name: "Member User",
    });
    expect(user2.user.instanceRole).toBe("user");

    // Non-admin cannot change instance settings.
    const forbiddenAdmin = await ctx.app.request("/api/v1/admin/settings", {
      method: "PATCH",
      headers: ctx.authHeaders(user2.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ registrationEnabled: false }),
    });
    expect(forbiddenAdmin.status).toBe(403);

    // Admin disables registration and renames instance.
    const patchAdmin = await ctx.app.request("/api/v1/admin/settings", {
      method: "PATCH",
      headers: ctx.authHeaders(body1.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        instanceName: "Family Travel Hub",
        registrationEnabled: false,
      }),
    });
    expect(patchAdmin.status).toBe(200);

    const metaRes = await ctx.app.request("/api/v1/meta");
    expect(metaRes.status).toBe(200);
    const meta = (await metaRes.json()) as {
      instanceName: string;
      deploymentMode: string;
      features: { registrationEnabled: boolean };
    };
    expect(meta.instanceName).toBe("Family Travel Hub");
    expect(meta.deploymentMode).toBe("self-hosted");
    expect(meta.features.registrationEnabled).toBe(false);

    // Subsequent registration fails with 403.
    const blockedReg = await ctx.app.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "blocked@meridian.local",
        name: "Blocked",
        password: "Password123!",
      }),
    });
    expect(blockedReg.status).toBe(403);
  });

  test("refresh token rotation detects token reuse and password change revokes sessions", async () => {
    const ctx = makeContext();
    const { accessToken, refreshToken } = await ctx.registerUser({
      email: "rotate@meridian.local",
      password: "OldPassword123!",
    });

    // Wrong password rejected.
    const badLogin = await ctx.app.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "rotate@meridian.local", password: "WrongPassword!" }),
    });
    expect(badLogin.status).toBe(401);

    // Rotate refresh token once.
    const ref1 = await ctx.app.request("/api/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    expect(ref1.status).toBe(200);
    const ref1Body = (await ref1.json()) as { accessToken: string; refreshToken: string };
    expect(ref1Body.refreshToken).not.toBe(refreshToken);

    // Replay the old already-rotated refresh token -> reuse detection revokes ALL active tokens.
    const replay = await ctx.app.request("/api/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    expect(replay.status).toBe(401);

    // Even the newly rotated token is now revoked because of reuse detection.
    const afterReuse = await ctx.app.request("/api/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: ref1Body.refreshToken }),
    });
    expect(afterReuse.status).toBe(401);

    // Fresh login + profile update + change password revokes sessions.
    const login2 = await ctx.app.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "rotate@meridian.local", password: "OldPassword123!" }),
    });
    expect(login2.status).toBe(200);
    const login2Body = (await login2.json()) as { accessToken: string; refreshToken: string };

    const patchMe = await ctx.app.request("/api/v1/auth/me", {
      method: "PATCH",
      headers: ctx.authHeaders(accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "Updated Traveler", homeCurrency: "GBP" }),
    });
    expect(patchMe.status).toBe(200);

    const changePw = await ctx.app.request("/api/v1/auth/change-password", {
      method: "POST",
      headers: ctx.authHeaders(login2Body.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        currentPassword: "OldPassword123!",
        newPassword: "NewPassword456!",
      }),
    });
    expect(changePw.status).toBe(200);

    const revokedRefresh = await ctx.app.request("/api/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: login2Body.refreshToken }),
    });
    expect(revokedRefresh.status).toBe(401);

    // Logout clears cookies cleanly.
    const logoutRes = await ctx.app.request("/api/v1/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(logoutRes.status).toBe(200);
  });

  test("personal API keys authenticate requests and stop working once revoked", async () => {
    const ctx = makeContext();
    const { accessToken } = await ctx.registerUser();

    const createKeyRes = await ctx.app.request("/api/v1/auth/api-keys", {
      method: "POST",
      headers: ctx.authHeaders(accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "Android Dev CLI", expiresInDays: 30 }),
    });
    expect(createKeyRes.status).toBe(201);
    const keyBody = (await createKeyRes.json()) as {
      apiKey: { id: string; keyPrefix: string };
      token: string;
    };
    expect(keyBody.token.startsWith("mrd_")).toBe(true);

    const meWithKey = await ctx.app.request("/api/v1/auth/me", {
      headers: ctx.authHeaders(keyBody.token),
    });
    expect(meWithKey.status).toBe(200);

    const listKeys = await ctx.app.request("/api/v1/auth/api-keys", {
      headers: ctx.authHeaders(accessToken),
    });
    expect(listKeys.status).toBe(200);
    const listBody = (await listKeys.json()) as { apiKeys: Array<{ id: string }> };
    expect(listBody.apiKeys).toHaveLength(1);

    const delKey = await ctx.app.request(`/api/v1/auth/api-keys/${keyBody.apiKey.id}`, {
      method: "DELETE",
      headers: ctx.authHeaders(accessToken),
    });
    expect(delKey.status).toBe(200);

    const afterRevoke = await ctx.app.request("/api/v1/auth/me", {
      headers: ctx.authHeaders(keyBody.token),
    });
    expect(afterRevoke.status).toBe(401);
  });

  test("rate limiter emits headers and blocks excess requests in hosted mode", async () => {
    const ctx = makeContext({
      DEPLOYMENT_MODE: "hosted",
      RATE_LIMIT_ENABLED: "true",
    });

    let lastStatus = 200;
    for (let i = 0; i < 15; i += 1) {
      const res = await ctx.app.request("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.99" },
        body: JSON.stringify({ email: "nobody@example.com", password: "Password123!" }),
      });
      lastStatus = res.status;
      if (lastStatus === 429) {
        expect(res.headers.get("retry-after")).toBeTruthy();
        break;
      }
    }
    expect(lastStatus).toBe(429);
  });

  test("live WebSocket /ws/trips/:tripId enforces auth, handles presence/ping, and broadcasts stop.created", async () => {
    const ctx = makeContext();
    const owner = await ctx.registerUser({ name: "Owner" });
    const editor = await ctx.registerUser({ name: "Editor" });
    const outsider = await ctx.registerUser({ name: "Outsider" });
    const trip = await ctx.createSampleTrip(owner.user.id);

    await ctx.db.insert(tripMembers).values({
      id: randomUUID(),
      tripId: trip.id,
      userId: editor.user.id,
      role: "editor",
      joinedAt: new Date().toISOString(),
    });

    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: ctx.app.fetch,
      websocket: websocket as unknown as Bun.WebSocketHandler<unknown>,
    });

    const socketsToClose: WebSocket[] = [];

    try {
      const baseHttp = `http://127.0.0.1:${server.port}`;
      const baseWs = `ws://127.0.0.1:${server.port}`;

      // Unauthenticated WS handshake fails with 401.
      const unauthRes = await fetch(`${baseHttp}/ws/trips/${trip.id}`);
      expect(unauthRes.status).toBe(401);

      // Non-member fails with 403.
      const outsiderRes = await fetch(
        `${baseHttp}/ws/trips/${trip.id}?token=${encodeURIComponent(outsider.accessToken)}`,
      );
      expect(outsiderRes.status).toBe(403);

      // Connect owner and editor via WebSocket.
      const ownerWs = await connectWs(
        `${baseWs}/ws/trips/${trip.id}?token=${encodeURIComponent(owner.accessToken)}`,
      );
      socketsToClose.push(ownerWs.ws);

      const state1 = await ownerWs.waitForEvent((e) => e.type === "presence.state");
      expect(Array.isArray(state1.payload?.users)).toBe(true);

      const editorWs = await connectWs(
        `${baseWs}/ws/trips/${trip.id}?token=${encodeURIComponent(editor.accessToken)}`,
      );
      socketsToClose.push(editorWs.ws);

      const joinedEvt = await ownerWs.waitForEvent(
        (e) => e.type === "presence.joined" && e.payload?.userId === editor.user.id,
      );
      expect(joinedEvt.payload?.name).toBe("Editor");

      // Ping -> pong check.
      ownerWs.ws.send(JSON.stringify({ type: "ping" }));
      const pongEvt = await ownerWs.waitForEvent((e) => e.type === "pong");
      expect(pongEvt.tripId).toBe(trip.id);

      // Creating a stop over HTTP broadcasts stop.created to live WS clients.
      const createStopRes = await fetch(`${baseHttp}/api/v1/trips/${trip.id}/stops`, {
        method: "POST",
        headers: ctx.authHeaders(editor.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          name: "Miradouro da Graca",
          category: "sight",
          lat: 38.7166,
          lng: -9.1314,
        }),
      });
      expect(createStopRes.status).toBe(201);

      const stopEvt = await ownerWs.waitForEvent((e) => e.type === "stop.created");
      expect(stopEvt.actorId).toBe(editor.user.id);
    } finally {
      for (const ws of socketsToClose) {
        ws.close();
      }
      server.stop(true);
    }
  });

  test("GET /openapi.json serves valid OpenAPI 3.1.0 across all 13 API modules", async () => {
    const ctx = makeContext();
    const res = await ctx.app.request("/openapi.json");
    expect(res.status).toBe(200);

    const spec = (await res.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe("3.1.0");

    const requiredPaths = [
      "/health",
      "/api/v1/meta",
      "/api/v1/admin/settings",
      "/api/v1/auth/register",
      "/api/v1/auth/login",
      "/api/v1/auth/refresh",
      "/api/v1/auth/api-keys",
      "/api/v1/trips",
      "/api/v1/trips/{tripId}",
      "/api/v1/trips/{tripId}/export",
      "/api/v1/public/trips/{shareToken}",
      "/api/v1/trips/{tripId}/members",
      "/api/v1/invites/{token}/accept",
      "/api/v1/trips/{tripId}/days",
      "/api/v1/trips/{tripId}/stops",
      "/api/v1/trips/{tripId}/stops/reorder",
      "/api/v1/trips/{tripId}/bookings",
      "/api/v1/trips/{tripId}/expenses",
      "/api/v1/trips/{tripId}/expenses/summary",
      "/api/v1/trips/{tripId}/checklists",
      "/api/v1/trips/{tripId}/attachments",
      "/api/v1/trips/{tripId}/sync",
      "/api/v1/geo/search",
      "/api/v1/geo/route",
      "/api/v1/geo/weather",
      "/api/v1/trips/{tripId}/days/{dayId}/optimize",
      "/api/v1/trips/{tripId}/ingest",
    ];

    for (const p of requiredPaths) {
      expect(spec.paths[p]).toBeDefined();
    }
  });
});
