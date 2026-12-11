# Blob storage — Step 3 (Render Disk) + S3 alternative

Date: 2026-12-10. Applies to `~/workspace/edie-chatt-standalone/`.

## What is stored as blobs

All user-uploaded files go through one interface, `BlobClient`
(`src/blobs.ts`: `put` / `getUrl` / `delete` / `head` / `list`,
plus `read` for serving). Call sites in `server/src/actions.ts`:

| Upload | Action | Key pattern | Limits |
| --- | --- | --- | --- |
| Profile photo | `setProfilePhoto` / `removeProfilePhoto` | `profile-photos/user-<id>-<ms>` | ≤ 2 MB, JPG/PNG/WebP |
| Own media gift | `payMediaGift` (then `sendPaidMediaGift`) | `media-gifts/user-<id>-<ms>-<hex>` | photo ≤ 4 MB, video ≤ 15 MB |
| Shop product image | `addShopProduct` / `deleteShopProduct` | `shop-products/product-<ms>-<n>` | ≤ 2 MB |

`getUrl(key)` returns `/blobs/<key>`; `server.ts` serves it with the
content type stored at upload time (blob keys have no file extension,
so the type must come from the stored metadata, not from the name).

## Chosen: Render Disk (single instance, no extra account)

- The store is plain files under one directory. The directory is
  configurable and nothing else changes between local and Render:
  `BLOB_DIR` env var wins, otherwise `./data/blobs` (see
  `resolveBlobDir()` in `src/blobs.ts`).
- On Render the disk is mounted at `/var/data` and `render.yaml`
  sets `BLOB_DIR=/var/data/blobs` (1 GB disk `edie-chatt-blobs`).
- A Render Disk is **single-instance only** — the service is pinned
  to `numInstances: 1` in `render.yaml`, which is fine: the app is
  one Bun process.
- Cost: ~$0.25/GB/month on top of the web service (check
  render.com/pricing; prices change).
- **A disk needs a paid web plan.** Render's free tier has no disk
  and its filesystem is ephemeral: anything written outside a disk
  is lost on the next deploy or restart, and a free service also
  sleeps after ~15 min idle. So the web plan in `render.yaml` is
  `0.5c-512mb` (~$7/month), not `free`. Do not switch it to `free`
  without also accepting that every uploaded photo/gift image will
  be lost on restart — for a $0 test deploy, remove the `disk:` block
  and the `BLOB_DIR` env var instead, and treat uploads as throwaway.

## Alternative: S3-compatible object storage (not implemented)

If blobs ever need to survive a multi-instance setup, or the disk
fills up, swap the `BlobClient` implementation — the call sites do
not change. Candidates: Cloudflare R2 or Backblaze B2 (both
S3-compatible; R2 has a free tier, B2 is pay-per-use).

What that swap needs (future work, not done here):
1. A new `createS3BlobStore()` in `src/blobs.ts` behind the same
   `BlobClient` interface (`put`/`getUrl`/`delete`/`head`/`list`/
   `read`), using the S3 API with `BLOB_BUCKET_URL`,
   `BLOB_ACCESS_KEY`, `BLOB_SECRET_KEY` from env vars.
2. Those three vars set in the Render Dashboard with `sync: false`
   in `render.yaml` — **never in the file, never in git**.
3. `getUrl()` would return the public bucket URL (or a signed URL)
   instead of `/blobs/<key>`; `server.ts` would stop serving
   `/blobs/` itself.
4. A one-off copy of the existing disk blobs into the bucket.

No S3 SDK is in `package.json` today, and no bucket exists.

## Local testing

```bash
# default: ./data/blobs
DATABASE_URL=postgres://edie:edie@localhost:5432/edie_chatt_test PORT=3103 bun run start
# or point the store elsewhere (this is how Render runs it):
BLOB_DIR=/tmp/edie-blobs-test DATABASE_URL=... PORT=3103 bun run start
```

Smoke test with blob upload: `scripts/smoke-test-blobs.sh`
(register → setProfilePhoto → GET the photo URL → removeProfilePhoto
→ buyCoins → payMediaGift → listPaidMediaGifts → GET the media URL).
Full log: `docs/STEP3-4-TESTLOG.md`.
