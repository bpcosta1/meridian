import type { ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { AppError } from "../lib/errors";
import type { AppEnv } from "../lib/openapi";

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  const requestId = c.get("requestId");

  if (err instanceof AppError) {
    return c.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
          requestId,
        },
      },
      err.status,
    );
  }

  if (err instanceof ZodError) {
    return c.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: err.issues,
          requestId,
        },
      },
      400,
    );
  }

  if (err instanceof HTTPException) {
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    return c.json(
      {
        error: {
          code: "HTTP_ERROR",
          message: err.message || "Request error",
          requestId,
        },
      },
      status as 400 | 401 | 403 | 404 | 500,
    );
  }

  const deps = c.get("deps");
  const isProd = deps?.config.NODE_ENV === "production";
  if (!isProd) {
    console.error("[meridian:error]", requestId, err);
  }

  return c.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: isProd
          ? "Internal server error"
          : err instanceof Error
            ? err.message
            : "Unknown error",
        requestId,
      },
    },
    500,
  );
};

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) => {
  return c.json(
    {
      error: {
        code: "ROUTE_NOT_FOUND",
        message: `Route not found: ${c.req.method} ${c.req.path}`,
        requestId: c.get("requestId"),
      },
    },
    404,
  );
};
