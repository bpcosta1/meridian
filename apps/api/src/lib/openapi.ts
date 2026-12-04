import { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppConfig } from "../config/env";
import type { AppDatabase } from "../db/client";
import type { RealtimeHub } from "../realtime/hub";
import { ErrorResponseSchema } from "./errors";
import type { StorageDriver } from "./storage";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  instanceRole: "admin" | "user";
  homeCurrency: string;
}

export interface TripMembership {
  tripId: string;
  userId: string;
  role: "owner" | "editor" | "viewer";
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface AppDeps {
  db: AppDatabase;
  config: AppConfig;
  storage: StorageDriver;
  realtime: RealtimeHub;
  fetchFn: FetchLike;
}

export type AppEnv = {
  Variables: {
    requestId: string;
    deps: AppDeps;
    user?: AuthUser;
    tripMembership?: TripMembership;
  };
};

export type AppContext = Context<AppEnv>;

export function createRouter(): OpenAPIHono<AppEnv> {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Request validation failed",
              details: result.error.issues,
              requestId: c.get("requestId"),
            },
          },
          400,
        );
      }
    },
  });
}

export const authSecurity: Array<Record<string, string[]>> = [
  { bearerAuth: [] },
  { cookieAuth: [] },
];

export const defaultErrorResponses = {
  400: {
    description: "Bad request or validation failure",
    content: {
      "application/json": {
        schema: ErrorResponseSchema,
      },
    },
  },
  401: {
    description: "Authentication required or token invalid",
    content: {
      "application/json": {
        schema: ErrorResponseSchema,
      },
    },
  },
  403: {
    description: "Insufficient permissions",
    content: {
      "application/json": {
        schema: ErrorResponseSchema,
      },
    },
  },
  404: {
    description: "Resource not found",
    content: {
      "application/json": {
        schema: ErrorResponseSchema,
      },
    },
  },
} as const;
