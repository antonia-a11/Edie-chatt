// Standalone database — Drizzle over PostgreSQL (Step 2, Render migration).
// Uses Bun's built-in Postgres client (bun:sql) via drizzle-orm/bun-sql;
// no extra driver dependency. DATABASE_URL is required:
//   postgres://user:password@host:5432/dbname
// (Render supplies it from the edie-chatt-db service; locally use the
//  test database created in docs/LOCAL-POSTGRES.md.)
// Applies the drizzle-pg/*.sql migrations, tracked in the
// __drizzle_migrations journal table (sha256 of each file), so a fresh
// database is created from scratch and re-runs are no-ops.
// The old SQLite code (Bun built-in SQLite + drizzle/*.sql) was removed
// in Step 2; the SQLite schema backup is /tmp/schema.sqlite.ts.bak.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SQL } from "bun";
import { drizzle, type BunSQLDatabase } from "drizzle-orm/bun-sql";
import * as schema from "../server/src/schema";

export type StandaloneDb = BunSQLDatabase<typeof schema>;

let cached: { url: string; db: StandaloneDb; sql: SQL } | null = null;

export function openDrizzleDb(url?: string): { db: StandaloneDb; sql: SQL } {
  const dbUrl = url ?? process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error(
      "DATABASE_URL is not set — Step 2 switched the standalone server to PostgreSQL. " +
        "Set it to a postgres:// URL (see README.md / docs/LOCAL-POSTGRES.md).",
    );
  }
  if (cached && cached.url === dbUrl) return { db: cached.db, sql: cached.sql };
  const sql = new SQL(dbUrl);
  const db = drizzle(sql, { schema });
  cached = { url: dbUrl, db, sql };
  return { db, sql };
}

export async function applyMigrations(sql: SQL, migrationsDir?: string): Promise<string[]> {
  const dir = migrationsDir ?? join(import.meta.dir, "..", "drizzle-pg");
  await sql.unsafe(
    "CREATE TABLE IF NOT EXISTS __drizzle_migrations (hash text PRIMARY KEY, created_at bigint NOT NULL)",
  );
  const applied = (await sql`SELECT hash FROM __drizzle_migrations`) as { hash: string }[];
  const done = new Set(applied.map((r) => r.hash));
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const newlyApplied: string[] = [];
  for (const f of files) {
    const content = readFileSync(join(dir, f), "utf8");
    const hash = createHash("sha256").update(content).digest("hex");
    if (done.has(hash)) continue;
    for (const stmt of content.split("--> statement-breakpoint")) {
      const s = stmt.trim();
      if (s) await sql.unsafe(s);
    }
    await sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES (${hash}, ${Date.now()})`;
    newlyApplied.push(f);
  }
  return newlyApplied;
}

export async function ensureMigrated(url?: string): Promise<StandaloneDb> {
  const { db, sql } = openDrizzleDb(url);
  await applyMigrations(sql);
  return db;
}
