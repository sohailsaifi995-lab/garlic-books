import "server-only";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");
const MIGRATE_OPTS = { migrationsFolder: MIGRATIONS, migrationsSchema: "garlic_books", migrationsTable: "__migrations" };

declare global {
  var __gbDb: Promise<DB> | undefined;
}

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { max: 3, prepare: false, idle_timeout: 20 });
    const db = drizzlePg(client, { schema });
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db, MIGRATE_OPTS);
    return db;
  }
  if (process.env.VERCEL) {
    throw new Error(
      "No database connected. In Vercel open Storage, add a Neon Postgres database to this project, then redeploy.",
    );
  }
  // Local use without a database server: a file-based Postgres (PGlite) in ./.data
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.GB_DATA_DIR || path.join(process.cwd(), ".data", "pglite");
  (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, MIGRATE_OPTS);
  return db as unknown as DB;
}

/** Returns the database, creating tables on first use. */
export function getDb(): Promise<DB> {
  if (!globalThis.__gbDb) {
    globalThis.__gbDb = connect().catch((err) => {
      globalThis.__gbDb = undefined;
      throw err;
    });
  }
  return globalThis.__gbDb;
}
