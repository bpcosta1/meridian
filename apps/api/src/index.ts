import { mkdirSync } from "node:fs";
import { createApp, websocket } from "./app";
import { loadConfig } from "./config/env";
import { createDatabase, runMigrations } from "./db/client";
import { createStorageDriver } from "./lib/storage";
import { RealtimeHub } from "./realtime/hub";

const config = loadConfig();

if (config.DATABASE_PATH !== ":memory:") {
  mkdirSync(config.DATA_DIR, { recursive: true });
}
if (config.STORAGE_DRIVER === "local") {
  mkdirSync(config.UPLOADS_DIR, { recursive: true });
}

const dbHandle = createDatabase(config.DATABASE_PATH);
runMigrations(dbHandle.db);

const storage = createStorageDriver(config);
const realtime = new RealtimeHub();

const app = createApp({
  db: dbHandle.db,
  config,
  storage,
  realtime,
  fetchFn: fetch,
});

const server = Bun.serve({
  hostname: config.HOST,
  port: config.PORT,
  fetch: app.fetch,
  websocket: websocket as unknown as Bun.WebSocketHandler<unknown>,
});

console.log(
  `Meridian API listening on http://${server.hostname}:${server.port} (mode=${config.DEPLOYMENT_MODE}, storage=${config.STORAGE_DRIVER})`,
);

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down Meridian API...`);
  server.stop(true);
  dbHandle.close();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
