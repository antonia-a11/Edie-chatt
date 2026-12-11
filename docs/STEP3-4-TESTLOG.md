# Step 3 + 4 test log — blob storage (Render Disk) + render.yaml

Date: 2026-12-10. Anton said "Pokracuj".

## Step 3 — what changed

- `src/blobs.ts` — added `resolveBlobDir(fallback)`: `$BLOB_DIR` wins,
  otherwise the local `./data/blobs` fallback. Added an additive
  `read(key)` method (bytes + stored content type) for serving;
  the `put`/`getUrl`/`delete`/`head`/`list` surface is unchanged.
- `src/ctx.ts` — both blob-store creations now use
  `resolveBlobDir(.../data/blobs)`.
- `server.ts` — `BLOB_DIR` from `resolveBlobDir()`; `GET /blobs/<key>`
  now serves via `blobStore.read()` so the stored content type is
  honoured (blob keys have no file extension, so Bun's `file()`
  guessed `application/octet-stream` for every upload before this).
  `/healthz` now reports `step: "4"`, `db: "postgres"` and `blobDir`.
- `docs/BLOB-STORAGE.md` — Render Disk (chosen) + S3 alternative.
- `scripts/smoke-test-blobs.sh` — new blob smoke test (see below).

## Step 4 — what changed

- `render.yaml` — rewritten from draft to production-ready and
  **validated against Render's official Blueprint JSON schema**
  (`https://render.com/schema/render.yaml.json`, 0 errors).
  - `runtime: node` (was the draft's `env: bun` — not a valid
    Blueprint runtime; the `env` field is deprecated and Render's
    spec requires `runtime`, one of node/python/ruby/go/elixir/
    rust/docker/image/static. Bun is a tool included in Render's
    native runtimes, not a runtime of its own — it runs via the
    build/start commands, pinned with `BUN_VERSION: "1.4.4"`,
    the version tested locally).
  - `plan: 0.5c-512mb` (paid, ~$7/month) + 1 GB disk
    `edie-chatt-blobs` mounted at `/var/data`, `BLOB_DIR=/var/data/blobs`.
    A disk REQUIRES a paid plan: the free tier has no disk and its
    filesystem is ephemeral (uploads lost on every deploy/restart).
  - `numInstances: 1` (a disk forces a single instance),
    `healthCheckPath: /healthz`, `autoDeployTrigger: commit`,
    `region: frankfurt` (web + database), `NODE_ENV: production`.
  - `DATABASE_URL` from the `edie-chatt-db` database below
    (`plan: free`, `postgresMajorVersion: "16"` — matches the
    locally tested Postgres 16.16; free Postgres is 1 GB and
    expires after 30 days, then needs a paid plan).
  - Build `bun install && bun run build`, start `bun run start`
    (as specified). No secrets in the file; the old draft's
    `BLOB_BUCKET_URL`/`BLOB_ACCESS_KEY`/`BLOB_SECRET_KEY`
    placeholders were removed (S3 keys, if ever used, go in the
    Render Dashboard, never in the file).
  - Estimated cost to start: ~$7.25/month (web + disk), ~$13/month
    once the database is paid — check render.com/pricing before
    applying; prices change.
- `package.json` — version 0.4.0; `packageManager` aligned to
  `bun@1.4.4` (the version actually tested; it said 1.3.10 before).

## Verified

- `bun run typecheck` (server + client) PASS.
- `bun run build:client` PASS (`build:client ok -> ./client/dist`).
- `render.yaml` YAML parses; Render JSON-schema validation PASS
  (0 errors). Service `edie-chatt` (node, 0.5c-512mb, /healthz),
  database `edie-chatt-db` (free, PG 16), disk 1 GB at /var/data.
- Blob smoke test `scripts/smoke-test-blobs.sh` (fresh Postgres
  `edie_chatt_blobs_test`, throwaway `BLOB_DIR=/tmp/edie-blobs-smoke`,
  server port 3104, stopped afterwards): **ALL PASS**
  - `/healthz` reports `blobDir: /tmp/edie-blobs-smoke` (proves
    `$BLOB_DIR` is honoured)
  - register Anton, buyCoins pack-3000
  - `setProfilePhoto` (1×1 PNG, 70 bytes) → `photoUrl`
    `/blobs/profile-photos/user-1-…`
  - `GET` the photo URL → 200, `Content-Type: image/png`,
    70 bytes (exact round-trip); file exists under `$BLOB_DIR`
  - `removeProfilePhoto` → same URL then 404
  - `payMediaGift` photo (2 500 coins, balance 3000 → 500),
    purchaseId 1
  - `listPaidMediaGifts` → mediaUrl; `GET` it → 200,
    `Content-Type: image/png`, 70 bytes
  - Full log: `/tmp/edie-blobs-smoke.log`
- Regression: Step 2 Postgres smoke test `scripts/smoke-test-pg.sh`
  re-run on a FRESH `edie_chatt_test` database: **21/21 PASS**
  (first re-run failed only because the database still held the
  Step 2 users — the script assumes a fresh DB; after
  DROP/CREATE it passed fully, hotel rent code 1361, balance 2100).
  Full log: `/tmp/edie-pg-smoke.log`
- Cleanup: blobs test database dropped, `/tmp/edie-blobs-smoke`
  removed, no server left running (ports 3103/3104 closed).

## Not done / blockers (unchanged)

- **Step 0 backup still missing** — live `app.db` + `blobs/` were
  never copied; no live user data has moved. It cannot move until
  a backup exists via the artifact data tools.
- Shop product image upload (`addShopProduct`) was NOT exercised
  in the smoke test — it uses the same `blobs.put` path as the two
  verified uploads, but it needs a founder + partner setup; verify
  it in Step 6 on Render.
- Nothing pushed to GitHub, no Render service created, no money
  spent, live artifact untouched. `render.yaml` alone deploys
  nothing — it only takes effect when the repo is connected in
  the Render Dashboard (Step 5/6).
