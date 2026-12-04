import { z } from "@hono/zod-openapi";

export const UserProfileSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    instanceRole: z.enum(["admin", "user"]),
    homeCurrency: z.string(),
    preferences: z.record(z.string(), z.unknown()),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("UserProfile");

export const AuthSessionResponseSchema = z
  .object({
    user: UserProfileSchema,
    accessToken: z.string(),
    refreshToken: z.string(),
    expiresAt: z.string(),
  })
  .openapi("AuthSessionResponse");

export const RegisterBodySchema = z
  .object({
    email: z.string().trim().email().max(254),
    name: z.string().trim().min(1).max(120),
    password: z.string().min(8).max(128),
    homeCurrency: z.string().trim().length(3).toUpperCase().optional(),
    deviceName: z.string().trim().max(120).optional(),
  })
  .openapi("RegisterBody");

export const LoginBodySchema = z
  .object({
    email: z.string().trim().email(),
    password: z.string().min(1).max(128),
    deviceName: z.string().trim().max(120).optional(),
  })
  .openapi("LoginBody");

export const RefreshBodySchema = z
  .object({
    refreshToken: z.string().min(16).optional(),
    deviceName: z.string().trim().max(120).optional(),
  })
  .openapi("RefreshBody");

export const LogoutBodySchema = z
  .object({
    refreshToken: z.string().min(16).optional(),
  })
  .openapi("LogoutBody");

export const UpdateProfileBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    avatarUrl: z.string().url().nullable().optional(),
    homeCurrency: z.string().trim().length(3).toUpperCase().optional(),
    preferences: z.record(z.string(), z.unknown()).optional(),
  })
  .openapi("UpdateProfileBody");

export const ChangePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .openapi("ChangePasswordBody");

export const ApiKeySchema = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    keyPrefix: z.string(),
    lastUsedAt: z.string().nullable(),
    expiresAt: z.string().nullable(),
    createdAt: z.string(),
  })
  .openapi("ApiKey");

export const CreateApiKeyBodySchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    expiresInDays: z.number().int().min(1).max(3650).optional(),
  })
  .openapi("CreateApiKeyBody");

export const CreateApiKeyResponseSchema = z
  .object({
    apiKey: ApiKeySchema,
    token: z.string(),
  })
  .openapi("CreateApiKeyResponse");

export const OkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("OkResponse");
