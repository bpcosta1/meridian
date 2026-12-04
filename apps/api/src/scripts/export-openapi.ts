import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createApp, OPENAPI_DOC_CONFIG } from "../app";
import { loadConfig } from "../config/env";
import { createDatabase, runMigrations } from "../db/client";
import { MemoryStorageDriver } from "../lib/storage";
import { RealtimeHub } from "../realtime/hub";

const config = loadConfig({
  NODE_ENV: "test",
  DATABASE_PATH: ":memory:",
  RATE_LIMIT_ENABLED: "false",
  JWT_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
});

const dbHandle = createDatabase(config.DATABASE_PATH);
runMigrations(dbHandle.db);

try {
  const app = createApp({
    db: dbHandle.db,
    config,
    storage: new MemoryStorageDriver(),
    realtime: new RealtimeHub(),
    fetchFn: async () => {
      throw new Error("Network disabled during OpenAPI export");
    },
  });

  const doc = app.getOpenAPI31Document(OPENAPI_DOC_CONFIG);
  const outPath = resolve(import.meta.dir, "../../../../packages/contracts/openapi.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
  console.log(`Exported OpenAPI 3.1 document to ${outPath}`);
} finally {
  dbHandle.close();
}
