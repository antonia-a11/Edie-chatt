# Edie chatt — standalone server (SYNCED 2026-12-11 evening with the live app)

**Sync 2026-12-11 ~21:52 CET (Anton approved: "Áno, zosynchronizuj
Ediechatt na Render"):** latest live app synced — virtual Bankomat (ATM)
replacing the wallet, hotel entry requests, Online/Offline, private
account, gift packages, Menu-only navigation, message trash, own-photo
background, profile moderation, raised daily limits, terms
`18plus-v16-2026-12-11`, 113 actions, and the home-screen icon (real
phone, gold frame, neon-pink display, "Ediechat" in the centre) served
at stable URLs (`/manifest.webmanifest`, `/icons/icon-*.png`, `/sw.js`)
so "Add to home screen" shows the pink icon. New PostgreSQL migration
`drizzle-pg/0002_sync_2026_12_11.sql` (9 new tables + users
last_seen_at/is_private, idempotent). Founder fee unchanged: flat
€3.50 per gift. Payments/payouts/SMS remain SIMULATED. Note: ATM card
unblock selfie check needs AI inference, unavailable on Render — it
fails safe with a Slovak error, never silently approves.

**Status: Synced 2026-12-11 with the CURRENT live Edie chatt artifact
(`messenger-aplikacia`) — Steps 3 + 4 DONE, plus the 11 Dec sync below.
Blob storage on a configurable directory (Render Disk:
`BLOB_DIR=/var/data/blobs`) with content-type-aware serving, and a
production-ready `render.yaml` validated against Render's official
Blueprint schema (0 errors). Server runs on PostgreSQL, blob upload
verified end to end. NOT deployed, NOT pushed to GitHub.**
Date: 2026-12-11. Anton said "Ideme dostať kód na gythub a rendem"
(lets get the code to GitHub and Render).

## Sync 2026-12-11 — what changed vs the 10 Dec standalone copy

The live artifact got many edits on 10–11 Dec after the first standalone
copy, so the standalone code was re-synced read-only from
`~/workspace/ts-spaces/messenger-aplikacia/` (same route Anton consented
to on 10 Dec; live artifact untouched, `app.db`/`blobs/` excluded).
Preserved from Steps 2–4: the PostgreSQL rewrite, blob/Disk handling,
`render.yaml`, and all standalone shims (SDK replacements, `main.tsx`
root, `build.mjs`, `fields.ts`).

- **Google/Facebook registration** — new `socialAuth` action (89 actions
  total, was 88) + `users.social_providers` column. New PG migration
  `drizzle-pg/0001_add_social_providers.sql` (`ALTER TABLE users ADD
  COLUMN social_providers text`); SQLite reference migration
  `drizzle/0021_add_social_sign_in_providers.sql` copied too. Simulated
  account picker (accounts used on this device, localStorage) — real
  OAuth still needs Google/Meta developer apps + the Render URL.
- **Typed date of birth** — registration DOB is now a typed DD.MM.RRRR
  field, not a calendar picker (client `Auth.tsx`); server 18+ check
  unchanged.
- **Profile** — e-mail no longer shown at the profile (nickname + photo
  only); profile panel scrollable, max 92dvh.
- **Bottom buttons + Gifts in video call** — safe-area padding so all
  bottom tabs are fully visible; pink Darčeky button visible above the
  call picture.
- **Video-call ringtones** — 5 presets (Klasické, Melódia, Zvončeky,
  Digitálne, Jemné) with preview + custom ringtone upload from the
  phone (client-only: localStorage + IndexedDB, `sound.ts`).
- **Incoming-call alert** — new `client/src/callAlert.ts`: ringing
  overlay, repeated vibration, wake lock, system notification when the
  app is in the background (web cannot ring over a locked phone like a
  native app — that needs Google Play + push).
- **Golden Piano gift** — new demo gift `zlaty-klavir` ("Zlatý klavír",
  €25 / 2 500 coins, founder €3.50, recipient 2 150 coins), picture
  `client/src/assets/zlaty-klavir.jpg`, featured card in the gallery.
  Shop had **61 gifts** at the 03:30 sync; on 11 Dec the owner kept
  only the 17 Ediechatt banknotes — every other gift was removed
  (see the 06:22 sync entry in `~/workspace/edie-agent/render-migration-progress.md`).
- Prices/terms UNCHANGED: founder flat €3.50 (350c) per gift, terms
  `18plus-v11-2026-12-10`. Payments/payouts/SMS remain SIMULATED.

## Verified after the sync (2026-12-11, fresh local PostgreSQL 16)

- `bun run typecheck` PASS; `bun run build:client` PASS (Golden Piano
  image in `client/dist/assets/`).
- `scripts/smoke-test-pg.sh` on a fresh DB: **21/21 PASS** (register/
  login/18+ gate, getShop 61 gifts ownerShare 350, buyCoins, friend
  request/accept, message, sendGift banka-10, hotel rent/enter, founder
  refusals). `/healthz` reports `wiredActions: 89`.
- Extra checks on the same fresh DB: `socialAuth` new Google account
  → `needs_adult_confirmation` without 18+ data, under-18 refused,
  with DOB+18++terms → `signed_in`; repeat sign-in works; same e-mail
  via Facebook refused ("already linked via Google"). Golden Piano
  sent to a registered contact → sender −2 500 coins, recipient wallet
  **+2 150 coins**, founder commission €3.50 recorded.
- `scripts/smoke-test-blobs.sh` on a fresh DB: **ALL PASS** (profile
  photo round-trip, media gift round-trip).
- Test databases dropped afterwards; no server left running.

Source (read-only, never edited): `~/workspace/ts-spaces/messenger-aplikacia/`
— copied with rsync in Step 1b, excluding `app.db*`, `blobs/`,
`node_modules/`, `.space-build/`, `audits/`, `dist-cvm/`. The live artifact
`messenger-aplikacia` was not edited, no `bun run build` was run in it,
and its `app.db` was never opened or copied.

## What Steps 3 + 4 did

- **Step 3 — blob storage on Render Disk.** `src/blobs.ts` gained
  `resolveBlobDir(fallback)`: `$BLOB_DIR` wins, otherwise local
  `./data/blobs`. On Render the disk is mounted at `/var/data` and
  `render.yaml` sets `BLOB_DIR=/var/data/blobs`. Added an additive
  `read(key)` method (bytes + stored content type); the
  `put`/`getUrl`/`delete`/`head`/`list` surface is unchanged.
  `server.ts` now serves `GET /blobs/<key>` via `blobStore.read()`,
  so uploads keep their real content type (blob keys have no file
  extension — Bun's `file()` used to guess `application/octet-stream`
  for every upload). `/healthz` reports `step: "4"` and `blobDir`.
  `docs/BLOB-STORAGE.md` documents the Disk choice and the
  S3-compatible alternative (not implemented; needs a new
  `BlobClient`, keys in the Dashboard, never in the file).
  **Important, verified against Render's docs: a disk needs a paid
  web plan.** The free tier has no disk and an ephemeral filesystem
  — uploads would be lost on every deploy/restart — so the web plan
  is `0.5c-512mb` (~$7/month), not `free`.
- **Step 4 — production-ready `render.yaml`.** Validated against
  Render's official Blueprint JSON schema: **0 errors**.
  `runtime: node` (the draft's `env: bun` is not a valid Blueprint
  runtime — `env` is deprecated; Bun is a tool inside Render's
  native runtimes, run via the build/start commands, pinned with
  `BUN_VERSION: "1.4.4"`, the version tested locally).
  Web service `edie-chatt` (frankfurt, `0.5c-512mb`, 1 instance —
  a disk forces single-instance, `healthCheckPath: /healthz`,
  build `bun install && bun run build`, start `bun run start`),
  1 GB disk `edie-chatt-blobs` at `/var/data`, Postgres
  `edie-chatt-db` (frankfurt, `plan: free`, PG 16 — matches the
  locally tested 16.16; free Postgres is 1 GB and expires after
  30 days, then needs a paid plan). `DATABASE_URL` comes from the
  database; no secrets in the file. Estimated cost to start
  ~$7.25/month, ~$13/month once the database is paid (check
  render.com/pricing; prices change).
- **Verified (Step 3+4, see `docs/STEP3-4-TESTLOG.md`):**
  typecheck PASS, `build:client` PASS, `render.yaml` schema PASS.
  New `scripts/smoke-test-blobs.sh` (fresh Postgres + throwaway
  `BLOB_DIR`, server stopped after): **ALL PASS** — setProfilePhoto
  → GET photo URL 200 `image/png` 70 bytes round-trip, file under
  `$BLOB_DIR`, remove → 404; payMediaGift photo (2 500 coins) →
  listPaidMediaGifts → GET media URL 200 `image/png` 70 bytes.
  Step 2 Postgres smoke test re-run on a fresh DB: **21/21 PASS**.
  Pricing/terms unchanged: founder flat `GIFT_FOUNDER_EUR_CENTS
  = 350`, terms `18plus-v11-2026-12-10`. Payments/payouts/SMS
  remain SIMULATED.

## What Step 2 did

- `server/src/schema.ts` — rewritten `drizzle-orm/sqlite-core` →
  `drizzle-orm/pg-core`. Same 35 tables, same fields, same rules —
  only the dialect changed: `sqliteTable` → `pgTable`, 32
  `integer(...autoIncrement)` ids → `serial`, 44
  `integer(..., { mode: "timestamp_ms" })` → `timestamp(..., { mode:
  "date", precision: 3 })` (still returns JS `Date`, so every
  `.getTime()` call in `actions.ts` works unchanged), 2
  `integer(..., { mode: "boolean" })` → `boolean`. Text enums stay
  plain `text` (no CHECK constraint — same as SQLite, validation is
  in the zod/action layer). Prices/terms untouched: founder flat
  €3.50 (350c) per gift, terms `18plus-v11-2026-12-10`, 18+.
  The old SQLite schema is backed up at `/tmp/schema.sqlite.ts.bak`
  only — it is NOT in this folder any more.
- `drizzle-pg/0000_brown_shriek.sql` — new Postgres migration,
  generated with `drizzle-kit generate` (drizzle-kit 0.31.7, config
  in `drizzle.config.ts`, dialect `postgresql`): 35 `CREATE TABLE`,
  32 `serial` ids, 44 `timestamp (3)`, 2 `boolean`, unique email,
  17 foreign keys. The old `drizzle/*.sql` (SQLite, 0020) is kept
  in the folder for reference only and is NEVER applied any more.
- `src/db.ts` — Drizzle over Postgres via Bun's built-in client
  (`bun:sql` + `drizzle-orm/bun-sql`, no extra driver). Requires
  `DATABASE_URL` (`postgres://…`). Applies `drizzle-pg/*.sql` on
  startup, tracked in the `__drizzle_migrations` journal table
  (sha256 per file) — re-runs are no-ops. SQLite code removed.
- `server/src/sdk-server.ts` — `Ctx.db` type is now
  `BunSQLDatabase` (`select`/`insert`/`update`/`delete` only;
  actions use nothing else — verified by grep).
- `src/ctx.ts` — async `initDb()` (applies migrations at startup);
  `createCtx()` stays sync per request. `server.ts` awaits
  `initDb()` before listening; `/healthz` reports `step: "2",
  db: "postgres"`.
- `package.json` — added `drizzle-kit` (dev) and `db:generate`
  script. `bun install` works.

## Verified (Step 2, local PostgreSQL — see below for test log)

- `bun run typecheck` — server AND client typechecks pass.
- `bun run build:client` — succeeds.
- Local Postgres 16 (Ubuntu apt, database `edie_chatt_test`,
  setup in `docs/LOCAL-POSTGRES.md`): server starts with
  `DATABASE_URL`, migration `0000_brown_shriek.sql` applies on
  first start (35 tables created), second start applies nothing.
  Smoke tests on the Postgres database (fresh, server stopped
  after): register (18+, DOB) → login → `me` → `getShop`
  (60 gifts, `ownerShareEurCents: 350`) → `buyCoins` →
  friend request → accept → message round-trip → `sendGift`
  banka-10 (balance 3100 → 2100) → `getHotel` (30 rooms) →
  hotel rent flow → all 200. Correct refusals: gift with
  insufficient balance, `getOwnerRevenue` for a non-founder.
  (Full command log: `docs/STEP2-TESTLOG.md`.)
- Pricing/terms unchanged: founder flat `GIFT_FOUNDER_EUR_CENTS
  = 350`, terms `18plus-v11-2026-12-10`. Payments/payouts/SMS
  remain SIMULATED.

## What Step 1b did (kept for history)

- Copied `client/src/`, `client/index.html`, `client/dist/`, `server/src/`
  (`actions.ts` 6,767 lines, `schema.ts`), `drizzle/` (0020 migrations),
  `package.json`, tsconfigs into this folder.
- `server/src/sdk-server.ts` — local replacement for `@hatch/space-sdk`:
  `defineAction` (generic, preserves zod request/response types), `z`,
  `Ctx` (`ctx.db<T>()` Drizzle accessor, `ctx.blobs` BlobClient,
  `invalidateQueries` no-op, `emit` no-op, `executePrivileged` throws).
  Only the SDK import line in `actions.ts` changed.
- `src/blobs.ts` — filesystem BlobClient: `put(key, data, {contentType})`,
  `getUrl` → `/blobs/<key>`, `delete`, `head`, `list`; keys may contain
  subdirectories (`profile-photos/…`, `media-gifts/…`, `shop-products/…`).
- `src/actions-registry.ts` — wires all 88 actions from `Actions`.
- `server.ts` — zod-validates every request/response, serves
  `client/dist/`, `/blobs/<key>`, `/healthz`.
- Client: `client/src/sdk-client.ts(x)` (typed `createActionClient`,
  `spaceQueryClient`, `SafeAreaTopScrim`, `fileToBase64`),
  `client/src/fields.ts` + generated `fields-generated.ts` (88 actions,
  from the zod schemas — replaces the SDK build-time macro),
  `client/src/api.ts` (fetch `/actions`), `main.tsx` (own QueryClient,
  root `id="root"`), `client/build.mjs` (own Bun.build + Tailwind).
  The built client is in `client/dist/` (rebuilt 2026-12-10).
- `package.json` — same deps as the live app minus `@hatch/space-sdk`,
  plus `bun-plugin-tailwind`; `bun install` works (59 packages).

## What is NOT done yet

- **Backup (Step 0) still missing — BLOCKER for data transfer:** live
  `app.db` and `blobs/` were deliberately NOT copied (task excluded
  them). A backup must be taken before live data can move to Postgres
  — via the artifact data tools, never by opening `app.db` with
  sqlite. Steps 2–4 verified the schema, server and blob uploads
  against FRESH Postgres databases only; no live user data has moved.
- Shop product image upload (`addShopProduct`) was not exercised in
  the blob smoke test (same `blobs.put` path as the two verified
  uploads, but needs founder + partner setup) — verify in Step 6.
- Step 5 GitHub `antonia-11/Edie-chatt`, Step 6 Render test.
  `render.yaml` alone deploys nothing.
- No real payments: Stripe/PayPal SDKs are not in the dependencies;
  that is separate work after migration (Gewerbe → Stripe).

## Run (local smoke test only)

```bash
cd ~/workspace/edie-chatt-standalone
bun install
bun run build:client
# local Postgres first — see docs/LOCAL-POSTGRES.md
DATABASE_URL=postgres://edie:edie@localhost:5432/edie_chatt_test PORT=3000 bun run start
curl localhost:3000/healthz
# blob uploads go to ./data/blobs by default; override with BLOB_DIR
# (on Render: BLOB_DIR=/var/data/blobs — see docs/BLOB-STORAGE.md)
# blob smoke test: DATABASE_URL=... bash scripts/smoke-test-blobs.sh
```

## Do NOT

- Push this folder to GitHub `antonia-11/Edie-chatt` yet (Step 5, after
  Step 3–4 decisions; `.gitignore` already excludes `node_modules/`,
  `data/app.db*`, `data/blobs/`, `.env`).
- Create Render services, spend money, contact Stripe.
- Claim payments are real — they are simulated (terms §5).
- Delete or modify the live artifact `messenger-aplikacia`.
