# Step 2 test log — PostgreSQL migration (2026-12-10, ~18:40 CET)

Local test only. No GitHub push, no Render service, no money spent.

## Environment

- PostgreSQL **16.16** (Ubuntu 24.04 `postgresql` package, cluster
  `16/main`, port 5432). Installed via a minimal apt source list
  (`/tmp/pg-minimal.list`, `main` only, one mirror) because the full
  `apt-get update` downloads ~400 MB of package lists on this VM.
  Cluster was down after install (policy-rc.d blocks autostart) —
  started manually with `sudo pg_ctlcluster 16 main start`.
- Test database: `edie_chatt_test`, owner/user `edie` (password `edie`,
  local throwaway only).
- Server: `DATABASE_URL=postgres://edie:edie@localhost:5432/edie_chatt_test
  PORT=3103 bun run server.ts`
- Test script: `scripts/smoke-test-pg.sh` (exit 0). Full curl log:
  `/tmp/edie-pg-smoke.log`, PASS/FAIL lines in `/tmp/edie-pg-smoke.err`.

## Results

### Typecheck / build / schema check

- `bun run typecheck` — server AND client pass.
- `bun run build:client` — ok → `./client/dist`.
- `DATABASE_URL=... bun x drizzle-kit check` — "Everything's fine"
  (generated migration matches the pg schema and the live DB).

### Migration

- First server start applied `drizzle-pg/0000_brown_shriek.sql`:
  **35 tables** created + `__drizzle_migrations` journal (1 row,
  sha256 `87d597fb…9edb`).
- Second server start applied nothing (journal still 1 row);
  `/healthz` → `{"ok":true,"service":"edie-chatt-standalone","step":"2","db":"postgres","wiredActions":88}`.

### Smoke test — 21/21 PASS

| Step | Result |
|---|---|
| register Anton Schmid (founder, DOB 1990-01-01, 18+, terms v11) | PASS, user id 1, terms `18plus-v11-2026-12-10` |
| register Test Mama | PASS, user id 2 |
| register under-18 (DOB 2015) | refused |
| login Anton / wrong password | PASS / refused |
| me | PASS |
| getShop | PASS — 60 gifts, `ownerShareEurCents: 350` |
| buyCoins pack-3000, pack-3000, pack-100 | PASS — balance 3000 → 6000 → 6100 |
| sendFriendRequest Anton→Mama | PASS, request id 1 |
| respondFriendRequest accept | PASS, contact id 1 |
| sendMessage / listMessages | PASS — "Ahoj, test z Postgresu!" |
| sendGift banka-10 (1000 coins) | PASS — balance 5100, totalCoins 1000, messageId 2 |
| sendGift banka-500 (insufficient) | refused |
| getHotel | PASS — 30 rooms, price 3000 coins |
| rentHotelRoom 7 | PASS — code `7234`, ends `2026-12-12T17:40:07.205Z`, balance 2100 |
| enterHotelRoom with code (Mama) | PASS |
| sendHotelMessage | PASS |
| getOwnerRevenue as founder / as non-founder | PASS / refused |

### Database state after the test (psql)

- `users`: 2 rows (Anton Schmid, Test Mama), both terms v11.
- `wallet`: Anton 2100 (= 6100 − 1000 gift − 3000 hotel).
- `commissions`: 1 row, `banka-10`, buyer_fee 350, recipient_fee 0,
  total 350 — founder's flat €3.50 confirmed in Postgres.
- `hotel_rentals`: room 7, tenant Anton Schmid, code 7234, closed false.
- `transactions`: topup +3000, +3000, +100, gift −1000, hotel −3000.
- `messages`: 1 text + 1 gift message; `hotel_messages`: 1 row.

## Notes / not tested here

- No live data moved: the test database was fresh. Live `app.db`
  backup (Step 0) is still missing — that is the blocker for the
  real data transfer to Postgres.
- Blob uploads (profile photos, media gifts) were not exercised in
  this run; `src/blobs.ts` is unchanged filesystem storage (Step 3).
- Call signaling tables exist in the migration but live WebRTC
  flows were not tested (same as Step 1b).
