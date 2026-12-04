import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { S3Client } from "bun";
import type { AppConfig } from "../config/env";
import { badRequest } from "./errors";

export interface StorageDriver {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

export class LocalStorageDriver implements StorageDriver {
  private readonly rootDir: string;

  constructor(baseDir: string) {
    this.rootDir = resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    const cleaned = key.replace(/^\/+/, "");
    if (!cleaned || cleaned.includes("\0") || cleaned.includes("..")) {
      throw badRequest("Invalid storage key", undefined, "INVALID_STORAGE_KEY");
    }
    const target = resolve(this.rootDir, cleaned);
    const rel = relative(this.rootDir, target);
    if (!rel || rel.startsWith("..") || rel.includes("/../")) {
      throw badRequest("Storage key escapes uploads directory", undefined, "INVALID_STORAGE_KEY");
    }
    return target;
  }

  async put(key: string, data: Uint8Array, _contentType: string): Promise<void> {
    const target = this.resolveSafePath(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async get(key: string): Promise<Uint8Array | null> {
    const target = this.resolveSafePath(key);
    try {
      const buf = await readFile(target);
      return new Uint8Array(buf);
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code === "ENOENT") {
        return null;
      }
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    await rm(target, { force: true });
  }
}

export class S3StorageDriver implements StorageDriver {
  private readonly client: S3Client;

  constructor(config: {
    bucket: string;
    endpoint?: string;
    region?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
  }) {
    this.client = new S3Client({
      bucket: config.bucket,
      endpoint: config.endpoint,
      region: config.region,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    });
  }

  async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
    await this.client.write(key, data, { type: contentType });
  }

  async get(key: string): Promise<Uint8Array | null> {
    const file = this.client.file(key);
    const exists = await file.exists();
    if (!exists) {
      return null;
    }
    return new Uint8Array(await file.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    await this.client.delete(key);
  }
}

export class MemoryStorageDriver implements StorageDriver {
  private readonly store = new Map<string, { data: Uint8Array; contentType: string }>();

  async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
    this.store.set(key, { data: new Uint8Array(data), contentType });
  }

  async get(key: string): Promise<Uint8Array | null> {
    const entry = this.store.get(key);
    return entry ? new Uint8Array(entry.data) : null;
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}

export function createStorageDriver(config: AppConfig): StorageDriver {
  if (config.STORAGE_DRIVER === "s3") {
    if (!config.S3_BUCKET) {
      throw new Error("S3_BUCKET must be configured when STORAGE_DRIVER=s3");
    }
    return new S3StorageDriver({
      bucket: config.S3_BUCKET,
      endpoint: config.S3_ENDPOINT,
      region: config.S3_REGION,
      accessKeyId: config.S3_ACCESS_KEY_ID,
      secretAccessKey: config.S3_SECRET_ACCESS_KEY,
    });
  }
  return new LocalStorageDriver(config.UPLOADS_DIR);
}
