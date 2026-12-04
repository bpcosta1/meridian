import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { type BunSQLiteDatabase, drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "./schema";

export type AppDatabase = BunSQLiteDatabase<typeof schema>;

export interface DatabaseHandle {
  db: AppDatabase;
  sqlite: Database;
  close: () => void;
}

const DEFAULT_MIGRATIONS_DIR = resolve(import.meta.dir, "../../drizzle");

export function createDatabase(dbPath: string): DatabaseHandle {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const sqlite = new Database(dbPath, { create: true });
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec("PRAGMA busy_timeout = 5000;");
  if (dbPath !== ":memory:") {
    sqlite.exec("PRAGMA journal_mode = WAL;");
    sqlite.exec("PRAGMA synchronous = NORMAL;");
  }

  const db = drizzle(sqlite, { schema });
  return {
    db,
    sqlite,
    close: () => sqlite.close(),
  };
}

export function runMigrations(
  db: AppDatabase,
  migrationsFolder: string = DEFAULT_MIGRATIONS_DIR,
): void {
  migrate(db, { migrationsFolder });
}
