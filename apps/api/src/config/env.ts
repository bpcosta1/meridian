import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

const booleanFromEnv = z.union([z.boolean(), z.string()]).transform((val) => {
  if (typeof val === "boolean") return val;
  const normalized = val.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
});

const rawEnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default("0.0.0.0"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEPLOYMENT_MODE: z.enum(["self-hosted", "hosted"]).default("self-hosted"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  ALLOWED_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:5173")
    .transform((raw) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  DATA_DIR: z.string().min(1).default("./data"),
  UPLOADS_DIR: z.string().min(1).default("./uploads"),
  DATABASE_PATH: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),
  ALLOW_REGISTRATION: booleanFromEnv.default(true),
  RATE_LIMIT_ENABLED: booleanFromEnv.default(true),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  S3_BUCKET: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(250).default(15),
  HOSTED_MAX_TRIPS_PER_USER: z.coerce.number().int().positive().default(50),
  PHOTON_BASE_URL: z.string().url().default("https://photon.komoot.io"),
  OSRM_BASE_URL: z.string().url().default("https://router.project-osrm.org"),
  OPEN_METEO_BASE_URL: z.string().url().default("https://api.open-meteo.com"),
  LLM_API_URL: z.string().url().optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().min(1).default("gpt-4o-mini"),
  WEB_DIST_DIR: z.string().optional(),
});

export interface AppConfig {
  PORT: number;
  HOST: string;
  NODE_ENV: "development" | "test" | "production";
  DEPLOYMENT_MODE: "self-hosted" | "hosted";
  APP_URL: string;
  ALLOWED_ORIGINS: string[];
  DATA_DIR: string;
  UPLOADS_DIR: string;
  DATABASE_PATH: string;
  JWT_SECRET: string;
  ENCRYPTION_KEY: string;
  ALLOW_REGISTRATION: boolean;
  RATE_LIMIT_ENABLED: boolean;
  STORAGE_DRIVER: "local" | "s3";
  S3_BUCKET?: string;
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  MAX_UPLOAD_MB: number;
  HOSTED_MAX_TRIPS_PER_USER: number;
  PHOTON_BASE_URL: string;
  OSRM_BASE_URL: string;
  OPEN_METEO_BASE_URL: string;
  LLM_API_URL?: string;
  LLM_API_KEY?: string;
  LLM_MODEL: string;
  WEB_DIST_DIR?: string;
}

function readOrBootstrapSecret(dataDir: string, filename: string, isMemoryDb: boolean): string {
  if (isMemoryDb) {
    return randomBytes(32).toString("hex");
  }
  mkdirSync(dataDir, { recursive: true });
  const filePath = resolve(dataDir, filename);
  if (existsSync(filePath)) {
    const existing = readFileSync(filePath, "utf8").trim();
    if (existing.length >= 32) {
      return existing;
    }
  }
  const generated = randomBytes(32).toString("hex");
  writeFileSync(filePath, `${generated}\n`, { mode: 0o600 });
  return generated;
}

function normalizeEncryptionKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  throw new Error("ENCRYPTION_KEY must be a 64-character hex string (32 bytes)");
}

export function loadConfig(overrides?: Record<string, string | undefined>): AppConfig {
  const merged: Record<string, string | undefined> = {
    ...process.env,
    ...overrides,
  };

  // Treat empty strings from compose/env templates as unset
  for (const key of [
    "DATABASE_PATH",
    "JWT_SECRET",
    "ENCRYPTION_KEY",
    "S3_BUCKET",
    "S3_ENDPOINT",
    "S3_REGION",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "LLM_API_URL",
    "LLM_API_KEY",
    "WEB_DIST_DIR",
  ]) {
    if (merged[key] === "") {
      delete merged[key];
    }
  }

  const parsed = rawEnvSchema.parse(merged);
  const dataDir = resolve(parsed.DATA_DIR);
  const uploadsDir = resolve(parsed.UPLOADS_DIR);
  const databasePath =
    parsed.DATABASE_PATH === ":memory:"
      ? ":memory:"
      : resolve(parsed.DATABASE_PATH ?? `${dataDir}/meridian.db`);
  const isMemoryDb = databasePath === ":memory:";

  let jwtSecret = parsed.JWT_SECRET?.trim();
  let encryptionKey = parsed.ENCRYPTION_KEY?.trim();

  if (parsed.DEPLOYMENT_MODE === "hosted") {
    if (!jwtSecret || jwtSecret.length < 32) {
      throw new Error("JWT_SECRET (min 32 characters) is required when DEPLOYMENT_MODE=hosted");
    }
    if (!encryptionKey) {
      throw new Error("ENCRYPTION_KEY (64-char hex) is required when DEPLOYMENT_MODE=hosted");
    }
    encryptionKey = normalizeEncryptionKey(encryptionKey);
  } else {
    if (!jwtSecret) {
      jwtSecret = readOrBootstrapSecret(dataDir, ".jwt_secret", isMemoryDb);
    } else if (jwtSecret.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters");
    }

    if (!encryptionKey) {
      encryptionKey = readOrBootstrapSecret(dataDir, ".encryption_key", isMemoryDb);
    } else {
      encryptionKey = normalizeEncryptionKey(encryptionKey);
    }
  }

  if (parsed.STORAGE_DRIVER === "s3" && !parsed.S3_BUCKET) {
    throw new Error("S3_BUCKET is required when STORAGE_DRIVER=s3");
  }

  return {
    PORT: parsed.PORT,
    HOST: parsed.HOST,
    NODE_ENV: parsed.NODE_ENV,
    DEPLOYMENT_MODE: parsed.DEPLOYMENT_MODE,
    APP_URL: parsed.APP_URL,
    ALLOWED_ORIGINS: parsed.ALLOWED_ORIGINS,
    DATA_DIR: dataDir,
    UPLOADS_DIR: uploadsDir,
    DATABASE_PATH: databasePath,
    JWT_SECRET: jwtSecret,
    ENCRYPTION_KEY: encryptionKey,
    ALLOW_REGISTRATION: parsed.ALLOW_REGISTRATION,
    RATE_LIMIT_ENABLED: parsed.RATE_LIMIT_ENABLED,
    STORAGE_DRIVER: parsed.STORAGE_DRIVER,
    S3_BUCKET: parsed.S3_BUCKET,
    S3_ENDPOINT: parsed.S3_ENDPOINT,
    S3_REGION: parsed.S3_REGION,
    S3_ACCESS_KEY_ID: parsed.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: parsed.S3_SECRET_ACCESS_KEY,
    MAX_UPLOAD_MB: parsed.MAX_UPLOAD_MB,
    HOSTED_MAX_TRIPS_PER_USER: parsed.HOSTED_MAX_TRIPS_PER_USER,
    PHOTON_BASE_URL: parsed.PHOTON_BASE_URL.replace(/\/$/, ""),
    OSRM_BASE_URL: parsed.OSRM_BASE_URL.replace(/\/$/, ""),
    OPEN_METEO_BASE_URL: parsed.OPEN_METEO_BASE_URL.replace(/\/$/, ""),
    LLM_API_URL: parsed.LLM_API_URL?.replace(/\/$/, ""),
    LLM_API_KEY: parsed.LLM_API_KEY,
    LLM_MODEL: parsed.LLM_MODEL,
    WEB_DIST_DIR: parsed.WEB_DIST_DIR ? resolve(parsed.WEB_DIST_DIR) : undefined,
  };
}
