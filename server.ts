// Standalone Edie chatt server (Step 4 — Render-ready).
//   GET  /            + static files from client/dist/
//   GET  /blobs/<key>  uploaded files (keys may contain subdirectories),
//                      served with the content type stored at upload time
//   GET  /healthz     liveness, no auth
//   POST /actions     { action, args } -> zod-validated handler(ctx, args)
//                      Session tokens live in args.token (as in the live app);
//                      Authorization/cookie tokens are also accepted and
//                      passed through as the request viewer.
// Run: bun run start  (PORT, DATABASE_URL env; DATABASE_URL required)
//   BLOB_DIR env (Step 3): blob directory — on Render /var/data/blobs
//   (persistent disk, see render.yaml); locally ./data/blobs.
// Migrations in drizzle-pg/ are applied automatically on startup.
import { serve, file } from "bun";
import { join } from "node:path";
import { createBlobStore, resolveBlobDir } from "./src/blobs";
import { createCtx, initDb } from "./src/ctx";
import { getHandler, isKnownAction, wiredActionCount, getActionDefinition } from "./src/actions-registry";

const PORT = Number(process.env.PORT ?? 3000);
const DIST = join(import.meta.dir, "client", "dist");
// Step 3: $BLOB_DIR wins (Render Disk); otherwise local ./data/blobs.
const BLOB_DIR = resolveBlobDir(join(import.meta.dir, "data", "blobs"));
const blobStore = createBlobStore(BLOB_DIR);

await initDb();

const server = serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/healthz") {
      return Response.json({ ok: true, service: "edie-chatt-standalone", step: "4", db: "postgres", blobDir: BLOB_DIR, wiredActions: wiredActionCount() });
    }
    if (url.pathname.startsWith("/blobs/")) {
      const key = decodeURIComponent(url.pathname.slice("/blobs/".length));
      if (!key || key.includes("..")) return new Response("bad key", { status: 400 });
      // Step 3: serve via the blob store so the stored content type
      // (image/png, image/jpeg, video/mp4, …) is honoured — blob keys
      // have no file extension, so Bun's file() would guess
      // application/octet-stream for every upload.
      const blob = await blobStore.read(key);
      if (!blob) return new Response("not found", { status: 404 });
      return new Response(blob.data, { headers: { "Content-Type": blob.contentType, "Cache-Control": "public, max-age=86400" } });
    }
    if (url.pathname === "/actions" && req.method === "POST") {
      let body: unknown;
      try { body = await req.json(); } catch { return Response.json({ error: "invalid_json" }, { status: 400 }); }
      const { action, args } = (body ?? {}) as { action?: unknown; args?: unknown };
      if (typeof action !== "string" || !isKnownAction(action)) {
        return Response.json({ error: "unknown_action", action: String(action ?? null) }, { status: 404 });
      }
      const def = getActionDefinition(action)!;
      const parsed = def.request.safeParse(args ?? {});
      if (!parsed.success) {
        return Response.json({ error: "invalid_request", action, issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
      }
      const auth = req.headers.get("authorization") ?? "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
      const ctx = createCtx({ viewer: { userId: null, sessionToken: token } });
      try {
        const result = await getHandler(action)!(ctx, parsed.data as Record<string, unknown>);
        const out = def.response.safeParse(result);
        if (!out.success) { console.error(`[actions] ${action} response failed validation`, out.error.issues); return Response.json({ error: "action_failed", action }, { status: 500 }); }
        return Response.json({ ok: true, result: out.data });
      } catch (err) {
        const message = err instanceof Error ? err.message : "action failed";
        console.error(`[actions] ${action} failed: ${message}`);
        return Response.json({ error: message, action }, { status: 400 });
      }
    }
    const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (rel.includes("..")) return new Response("bad path", { status: 400 });
    // Service worker + manifest must never be cached stale, or phones
    // keep an old push worker / icon after a deploy.
    const staticHeaders = (rel === "sw.js" || rel === "manifest.webmanifest")
      ? { "Cache-Control": "no-cache, no-store, must-revalidate" } : undefined;
    const f = file(join(DIST, rel));
    if (await f.exists()) return new Response(f, staticHeaders ? { headers: staticHeaders } : undefined);
    // Banknote-image fix (11 Dec 2026): older builds wrote hashed assets
    // under dist/assets/ while the JS bundle referenced them as
    // "./<name>-<hash>.<ext>" (no assets/ prefix); newer builds emit them
    // flat in dist/. Serve from either place, so both layouts work.
    const base = rel.split("/").pop()!;
    for (const cand of [join(DIST, "assets", base), join(DIST, base)]) {
      const inCand = file(cand);
      if (await inCand.exists()) return new Response(inCand);
    }
    // A request for a static file that does not exist anywhere must be a
    // 404 — never the SPA HTML. Returning index.html for a .png made every
    // missing image fail silently as "HTML, not an image" on Render.
    if (/\.(png|jpe?g|webp|gif|svg|mp4|webm|css|js|mjs|map|ico|webmanifest|json|txt|woff2?|ttf)$/i.test(rel)) {
      return new Response("asset not found", { status: 404 });
    }
    const index = file(join(DIST, "index.html"));
    if (await index.exists()) return new Response(index);
    return new Response("edie-chatt standalone — client build not yet exported", { status: 503 });
  },
});
console.log(`[edie-chatt] Step-4 (Render-ready, Postgres + Disk blobs) listening on http://localhost:${server.port} (wired actions: ${wiredActionCount()}, blobs: ${BLOB_DIR})`);
