import { createRoute, z } from "@hono/zod-openapi";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { unauthorized } from "../../lib/errors";
import {
  type AppContext,
  authSecurity,
  createRouter,
  defaultErrorResponses,
} from "../../lib/openapi";
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, requireAuth } from "../../middleware/auth";
import { createRateLimiter } from "../../middleware/rate-limit";
import {
  ApiKeySchema,
  AuthSessionResponseSchema,
  ChangePasswordBodySchema,
  CreateApiKeyBodySchema,
  CreateApiKeyResponseSchema,
  LoginBodySchema,
  LogoutBodySchema,
  OkResponseSchema,
  RefreshBodySchema,
  RegisterBodySchema,
  UpdateProfileBodySchema,
  UserProfileSchema,
} from "./schemas";
import {
  changeUserPassword,
  createUserApiKey,
  getUserProfile,
  listUserApiKeys,
  loginUserAccount,
  registerUserAccount,
  revokeRefreshToken,
  revokeUserApiKey,
  rotateRefreshToken,
  updateUserProfile,
} from "./service";

function wantsCookieAuth(c: AppContext): boolean {
  return c.req.header("x-client-type") === "web" || c.req.query("cookies") === "true";
}

function applySessionCookies(c: AppContext, accessToken: string, refreshToken: string): void {
  if (!wantsCookieAuth(c)) return;
  const { config } = c.get("deps");
  const secure = config.NODE_ENV === "production" && config.APP_URL.startsWith("https://");

  setCookie(c, ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure,
    sameSite: "Lax",
    path: "/",
    maxAge: 900,
  });

  setCookie(c, REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: "Lax",
    path: "/api/v1/auth",
    maxAge: 30 * 24 * 60 * 60,
  });
}

function clearSessionCookies(c: AppContext): void {
  deleteCookie(c, ACCESS_COOKIE_NAME, { path: "/" });
  deleteCookie(c, REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
}

const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  hostedMaxRequests: 12,
  keyPrefix: "auth",
});

const registerRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/register",
  tags: ["Auth"],
  summary: "Create a user account",
  middleware: [authRateLimiter],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: RegisterBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Account created",
      content: { "application/json": { schema: AuthSessionResponseSchema } },
    },
    400: defaultErrorResponses[400],
    403: defaultErrorResponses[403],
    409: {
      description: "Email already exists",
      content: {
        "application/json": {
          schema: defaultErrorResponses[400].content["application/json"].schema,
        },
      },
    },
  },
});

const loginRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Authenticate with email and password",
  middleware: [authRateLimiter],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: LoginBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Authenticated",
      content: { "application/json": { schema: AuthSessionResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const refreshRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate refresh token and issue a fresh access token",
  middleware: [authRateLimiter],
  request: {
    body: {
      required: false,
      content: { "application/json": { schema: RefreshBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Session refreshed",
      content: { "application/json": { schema: AuthSessionResponseSchema } },
    },
    401: defaultErrorResponses[401],
  },
});

const logoutRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/logout",
  tags: ["Auth"],
  summary: "Revoke refresh token and clear session cookies",
  request: {
    body: {
      required: false,
      content: { "application/json": { schema: LogoutBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Logged out",
      content: { "application/json": { schema: OkResponseSchema } },
    },
  },
});

const getMeRoute = createRoute({
  method: "get",
  path: "/api/v1/auth/me",
  tags: ["Auth"],
  summary: "Get current authenticated user profile",
  security: authSecurity,
  middleware: [requireAuth],
  responses: {
    200: {
      description: "User profile",
      content: { "application/json": { schema: UserProfileSchema } },
    },
    401: defaultErrorResponses[401],
  },
});

const updateMeRoute = createRoute({
  method: "patch",
  path: "/api/v1/auth/me",
  tags: ["Auth"],
  summary: "Update current user profile",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: UpdateProfileBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated user profile",
      content: { "application/json": { schema: UserProfileSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const changePasswordRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/change-password",
  tags: ["Auth"],
  summary: "Change password and revoke active refresh sessions",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: ChangePasswordBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Password updated",
      content: { "application/json": { schema: OkResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const listApiKeysRoute = createRoute({
  method: "get",
  path: "/api/v1/auth/api-keys",
  tags: ["Auth"],
  summary: "List personal API keys",
  security: authSecurity,
  middleware: [requireAuth],
  responses: {
    200: {
      description: "Personal API keys",
      content: {
        "application/json": {
          schema: z.object({ apiKeys: z.array(ApiKeySchema) }),
        },
      },
    },
    401: defaultErrorResponses[401],
  },
});

const createApiKeyRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/api-keys",
  tags: ["Auth"],
  summary: "Create a personal API key (mrd_ prefix)",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: CreateApiKeyBodySchema } },
    },
  },
  responses: {
    201: {
      description: "API key created",
      content: { "application/json": { schema: CreateApiKeyResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const deleteApiKeyRoute = createRoute({
  method: "delete",
  path: "/api/v1/auth/api-keys/{keyId}",
  tags: ["Auth"],
  summary: "Revoke a personal API key",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: z.object({ keyId: z.string().uuid() }),
  },
  responses: {
    200: {
      description: "API key revoked",
      content: { "application/json": { schema: OkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    404: defaultErrorResponses[404],
  },
});

export function createAuthRouter() {
  const router = createRouter();

  router.openapi(registerRoute, async (c) => {
    const deps = c.get("deps");
    const body = c.req.valid("json");
    const session = await registerUserAccount(deps, body);
    applySessionCookies(c, session.accessToken, session.refreshToken);
    return c.json(session, 201);
  });

  router.openapi(loginRoute, async (c) => {
    const deps = c.get("deps");
    const body = c.req.valid("json");
    const session = await loginUserAccount(deps, body);
    applySessionCookies(c, session.accessToken, session.refreshToken);
    return c.json(session, 200);
  });

  router.openapi(refreshRoute, async (c) => {
    const deps = c.get("deps");
    let body: { refreshToken?: string; deviceName?: string } = {};
    try {
      body = c.req.valid("json") ?? {};
    } catch {
      body = {};
    }
    const token = body.refreshToken ?? getCookie(c, REFRESH_COOKIE_NAME);
    if (!token) {
      throw unauthorized("Refresh token is required", "MISSING_REFRESH_TOKEN");
    }
    const session = await rotateRefreshToken(deps, token, body.deviceName);
    applySessionCookies(c, session.accessToken, session.refreshToken);
    return c.json(session, 200);
  });

  router.openapi(logoutRoute, async (c) => {
    const deps = c.get("deps");
    let bodyToken: string | undefined;
    try {
      bodyToken = c.req.valid("json")?.refreshToken;
    } catch {
      bodyToken = undefined;
    }
    const token = bodyToken ?? getCookie(c, REFRESH_COOKIE_NAME);
    await revokeRefreshToken(deps, token);
    clearSessionCookies(c);
    return c.json({ ok: true as const }, 200);
  });

  router.openapi(getMeRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const profile = await getUserProfile(deps, user.id);
    return c.json(profile, 200);
  });

  router.openapi(updateMeRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const body = c.req.valid("json");
    const profile = await updateUserProfile(deps, user.id, body);
    return c.json(profile, 200);
  });

  router.openapi(changePasswordRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const body = c.req.valid("json");
    await changeUserPassword(deps, user.id, body.currentPassword, body.newPassword);
    clearSessionCookies(c);
    return c.json({ ok: true as const }, 200);
  });

  router.openapi(listApiKeysRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const items = await listUserApiKeys(deps, user.id);
    return c.json({ apiKeys: items }, 200);
  });

  router.openapi(createApiKeyRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const body = c.req.valid("json");
    const result = await createUserApiKey(deps, user.id, body);
    return c.json(result, 201);
  });

  router.openapi(deleteApiKeyRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { keyId } = c.req.valid("param");
    await revokeUserApiKey(deps, user.id, keyId);
    return c.json({ ok: true as const }, 200);
  });

  return router;
}
