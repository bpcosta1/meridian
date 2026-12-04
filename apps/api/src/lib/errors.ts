import { z } from "@hono/zod-openapi";

export const ErrorDetailSchema = z
  .object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string().optional(),
  })
  .openapi("ErrorDetail");

export const ErrorResponseSchema = z
  .object({
    error: ErrorDetailSchema,
  })
  .openapi("ErrorResponse");

export type HttpErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502;

export class AppError extends Error {
  readonly status: HttpErrorStatus;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: HttpErrorStatus, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown, code = "BAD_REQUEST"): AppError {
  return new AppError(400, code, message, details);
}

export function unauthorized(message = "Authentication required", code = "UNAUTHORIZED"): AppError {
  return new AppError(401, code, message);
}

export function forbidden(message = "Insufficient permissions", code = "FORBIDDEN"): AppError {
  return new AppError(403, code, message);
}

export function notFound(message = "Resource not found", code = "NOT_FOUND"): AppError {
  return new AppError(404, code, message);
}

export function conflict(message: string, code = "CONFLICT", details?: unknown): AppError {
  return new AppError(409, code, message, details);
}

export function payloadTooLarge(message: string, code = "PAYLOAD_TOO_LARGE"): AppError {
  return new AppError(413, code, message);
}

export function unprocessable(
  message: string,
  details?: unknown,
  code = "UNPROCESSABLE_ENTITY",
): AppError {
  return new AppError(422, code, message, details);
}

export function tooManyRequests(message = "Too many requests", code = "RATE_LIMITED"): AppError {
  return new AppError(429, code, message);
}
