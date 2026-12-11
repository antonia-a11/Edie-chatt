// Standalone blob store — filesystem replacement for ctx.blobs.
// Same surface actions.ts uses: put(key, data, {contentType}), getUrl(key),
// delete(key); plus head/list. Keys are caller-chosen paths such as
// "profile-photos/user-1-123456" (subdirectories are created).
// Served by server.ts at GET /blobs/<key>.
//
// Step 3 — Render Disk: the store directory is configurable, NOT
// hard-coded, so the same code runs locally and on Render:
//   BLOB_DIR=/var/data/blobs   <- Render: the persistent disk mounted
//                                at /var/data (see render.yaml + docs/BLOB-STORAGE.md)
//   BLOB_DIR unset             <- local dev/test: the caller-supplied
//                                fallback (./data/blobs in this repo).
// A Render Disk is single-instance only and needs a paid plan
// (free tier has no disk; anything written outside a disk is lost on
// the next deploy/restart). The S3-compatible alternative is documented
// in docs/BLOB-STORAGE.md — it needs a different BlobClient, not a
// different call site: every action only uses put/getUrl/delete/head/list.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";

/** Resolve the blob directory: $BLOB_DIR wins, otherwise the fallback. */
export function resolveBlobDir(fallbackDir: string): string {
  const env = process.env.BLOB_DIR?.trim();
  if (env) return resolve(env);
  return resolve(fallbackDir);
}

export type BlobPutData = string | ArrayBuffer | ArrayBufferView | Blob;

export interface BlobMetadata { key: string; contentType: string; size: number; sizeBytes: number; createdAtMs: number; updatedAtMs: number; public: boolean; }

export interface BlobClient {
  put(key: string, data: BlobPutData, options?: { contentType?: string; public?: boolean }): Promise<void>;
  getUrl(key: string, options?: { expiresInSeconds?: number; public?: boolean }): Promise<string>;
  delete(key: string): Promise<void>;
  head(key: string): Promise<BlobMetadata | null>;
  list(prefix?: string): Promise<BlobMetadata[]>;
  /** Read a blob's bytes together with its stored content type (for GET /blobs/<key>). Added in Step 3; the put/getUrl/delete/head/list surface is unchanged. */
  read(key: string): Promise<{ data: Buffer; contentType: string } | null>;
}

function toBuffer(data: BlobPutData): Buffer {
  if (typeof data === "string") return Buffer.from(data, "utf8");
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  throw new Error("Blob put: Blob data must be converted to bytes by the caller");
}

export function createBlobStore(dir: string): BlobClient {
  mkdirSync(dir, { recursive: true });
  const indexPath = join(dir, "index.json");
  const readIndex = (): Record<string, { contentType?: string }> => {
    if (!existsSync(indexPath)) return {};
    try { return JSON.parse(readFileSync(indexPath, "utf8")); } catch { return {}; }
  };
  const writeIndex = (idx: Record<string, { contentType?: string }>) =>
    writeFileSync(indexPath, JSON.stringify(idx, null, 2));
  const safePath = (key: string) => {
    if (!key || key.includes("..")) throw new Error("bad blob key");
    return join(dir, key);
  };
  return {
    async put(key, data, options) {
      const buf = data instanceof Blob ? Buffer.from(await data.arrayBuffer()) : toBuffer(data as BlobPutData);
      const p = safePath(key);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, buf);
      const idx = readIndex();
      idx[key] = { contentType: options?.contentType };
      writeIndex(idx);
    },
    async getUrl(key) {
      const p = safePath(key);
      if (!existsSync(p)) throw new Error(`blob not found: ${key}`);
      return `/blobs/${key}`;
    },
    async delete(key) {
      const p = safePath(key);
      if (existsSync(p)) unlinkSync(p);
      const idx = readIndex(); delete idx[key]; writeIndex(idx);
    },
    async head(key) {
      const p = safePath(key);
      if (!existsSync(p)) return null;
      const st = statSync(p);
      const idx = readIndex();
      return { key, contentType: idx[key]?.contentType ?? "application/octet-stream", size: st.size, sizeBytes: st.size, createdAtMs: st.birthtimeMs, updatedAtMs: st.mtimeMs, public: false };
    },
    async read(key) {
      const p = safePath(key);
      if (!existsSync(p)) return null;
      const idx = readIndex();
      return { data: readFileSync(p), contentType: idx[key]?.contentType ?? "application/octet-stream" };
    },
    async list(prefix = "") {
      const out: BlobMetadata[] = [];
      const walk = (d: string, rel: string) => {
        for (const e of readdirSync(d, { withFileTypes: true })) {
          if (e.name === "index.json") continue;
          const r = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) walk(join(d, e.name), r);
          else if (r.startsWith(prefix)) { const h = awaitHead(join(d, e.name), r); if (h) out.push(h); }
        }
      };
      const awaitHead = (p: string, r: string): BlobMetadata | null => {
        const st = statSync(p); const idx = readIndex();
        return { key: r, contentType: idx[r]?.contentType ?? "application/octet-stream", size: st.size, sizeBytes: st.size, createdAtMs: st.birthtimeMs, updatedAtMs: st.mtimeMs, public: false };
      };
      walk(dir, "");
      return out;
    },
  };
}

// Backwards-compatible alias used by the Step-1 shim code.
export type BlobStore = BlobClient;
export { createHash };
