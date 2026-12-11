// Standalone ctx — replaces the @hatch/space-sdk PortableCtx/Ctx.
// Shape actions.ts relies on:
//   ctx.db<T>()          -> Drizzle database (Postgres since Step 2)
//   ctx.blobs            -> BlobClient (put/getUrl/delete/head/list)
//   ctx.invalidateQueries() -> no-op (standalone client refetches via React Query)
//   ctx.slug / invocationId / spaceDir / emit / executePrivileged
//
// Startup must await initDb() once (server.ts does this before listen)
// so migrations are applied; createCtx() is then sync per request.
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { createBlobStore, resolveBlobDir, type BlobClient } from "./blobs";
import { ensureMigrated, openDrizzleDb, type StandaloneDb } from "./db";
import type { Ctx } from "../server/src/sdk-server";

export interface Viewer { userId: number | null; sessionToken: string | null; }
export type StandaloneCtx = Ctx;

let shared: { db: StandaloneDb; blobs: BlobClient } | null = null;

export async function initDb(databaseUrl?: string): Promise<StandaloneDb> {
  if (!shared) {
    const db = await ensureMigrated(databaseUrl);
    // Step 3: $BLOB_DIR wins (Render: /var/data/blobs on the disk);
    // otherwise the local ./data/blobs fallback.
    const blobs = createBlobStore(resolveBlobDir(join(import.meta.dir, "..", "data", "blobs")));
    shared = { db, blobs };
  }
  return shared.db;
}

export function createCtx(opts: { databaseUrl?: string; viewer?: Viewer } = {}): Ctx {
  if (!shared) {
    // Migrations are applied by initDb() at server startup. If a caller
    // skipped it, open the DB without migrating (fails loudly without
    // DATABASE_URL) rather than silently serving an unmigrated database.
    const { db } = openDrizzleDb(opts.databaseUrl);
    const blobs = createBlobStore(resolveBlobDir(join(import.meta.dir, "..", "data", "blobs")));
    shared = { db, blobs };
  }
  return {
    db: (() => shared!.db) as unknown as Ctx["db"],
    blobs: shared.blobs,
    viewer: opts.viewer,
    slug: "edie-chatt",
    invocationId: randomUUID(),
    spaceDir: join(import.meta.dir, ".."),
    invalidateQueries: () => {},
    emit: () => {},
    executePrivileged: async () => { throw new Error("privileged contracts are not available in the standalone server"); },
  } as Ctx;
}
