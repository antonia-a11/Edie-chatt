# Push to GitHub — antonia-a11/Edie-chatt (Step 5)

> Status 2026-12-10: the code in this folder is READY TO PUSH.
> Nothing has been pushed yet — there is no authenticated GitHub
> login in this environment (`gh auth status`: not logged in), and
> Anton's GitHub password / token must never be asked for, stored,
> or used by an agent. The push needs Anton (or the parent agent in
> a browser session where Anton is logged in).

## What is in this folder

`~/workspace/edie-chatt-standalone-push/` is a clean COPY of
`~/workspace/edie-chatt-standalone/` (the working folder), made
2026-12-10 for Step 5. Excluded from the copy: `node_modules/`,
`client/dist/` (rebuilt by `bun run build` on Render), `*.tsbuildinfo`,
`data/blobs/` (user uploads — empty here), `.git`.

Verified before push:
- No `.env`, no `*.db` / `*.sqlite`, no `blobs/`, no private keys,
  no Stripe/PayPal keys, no GitHub token in the tracked files
  (checked with a secret scan; the only `DATABASE_URL` mention is
  the env-var name in `src/db.ts` — the value comes from Render).
- `render.yaml` validated against Render's Blueprint schema (0 errors):
  web `edie-chatt`, runtime `node`, build `bun install && bun run build`,
  start `bun run start`, `healthCheckPath: /healthz`,
  Postgres `edie-chatt-db` (free, PG 16, Frankfurt).
- `package.json` 0.4.0: `start` = `bun run server.ts`,
  `build` = `bun run build:client`; typecheck + client build PASS,
  Postgres smoke test 21/21 PASS, blob smoke test PASS (Steps 2–4).
- Prices/terms unchanged: founder flat €3.50 per gift, terms
  `18plus-v11-2026-12-10`, 18+. Payments, payouts and SMS are still
  SIMULATED — this push does not make real money move.

## WARNING — the repo is PUBLIC

Anton created `antonia-a11/Edie-chatt` as a **Public** repository.
Pushing puts this source code where anyone on the internet can read
it. That is fine for the app code (no secrets in it), but it is a
conscious choice: if Anton wants the code private, change the repo
to Private on GitHub BEFORE pushing (Settings → Danger Zone →
Change visibility). The live Edie chatt data (users, wallets,
messages, hotel codes) is NOT in this folder and must never be pushed.

## Fix the repo description typo (do this on GitHub, 1 minute)

The repo description currently says "video kills" — it should say
"video calls". On github.com/antonia-a11/Edie-chatt: click the gear
⚙️ next to "About" (top right) → edit Description to:
`Messenger-like app with video calls, chat and paid gift gallery`
→ Save changes. (Agents cannot edit GitHub directly.)

## The 3-step push (Anton / browser agent)

Run these in a terminal where Anton is logged in to GitHub
(or paste them in the GitHub web flow — see step 3 alternative).
The copy already has a local git repo with one commit (`Step 5:
standalone Edie chatt for Render`); if it does not, run
`git init && git add -A && git commit -m "Step 5: standalone Edie chatt for Render"`
inside `edie-chatt-standalone-push/` first.

```bash
cd ~/workspace/edie-chatt-standalone-push
git remote add origin https://github.com/antonia-a11/Edie-chatt.git
git branch -M main
git push -u origin main
```

GitHub will ask Anton to log in / authorise (browser or device
flow) — that login is his, an agent must not type his password
or a token for him. After the push, check on GitHub that
`render.yaml`, `package.json`, `server.ts` and `server/src/actions.ts`
are visible and that there is NO `.env`, `*.db` or `blobs/` file.

Alternative without a terminal: on github.com/antonia-a11/Edie-chatt
→ "Add file" → "Upload files" → drag the contents of this folder
(except `node_modules/`, `client/dist/`, `data/`) → Commit.
This works but is slower and error-prone for ~120 files; the
`git push` above is preferred.

## What happens after the push (Step 6 — NOT done yet)

1. In the Render Dashboard (Anton is logged in there):
   New → Blueprint → connect repo `antonia-a11/Edie-chatt` → Apply.
2. Render creates web service `edie-chatt` + Postgres `edie-chatt-db`.
3. **Cost — needs Anton's explicit approval before applying:**
   ~$7.25/month to start (web 0.5c-512mb ~$7 + disk 1 GB ~$0.25),
   ~$13/month once the free Postgres expires after 30 days
   (paid DB ~$6/month). The paid web plan is REQUIRED for the disk;
   on the free plan uploaded photos/gifts would be lost on every
   restart and the service sleeps after ~15 min idle.
   Do NOT apply the Blueprint until Anton says yes to this cost.
4. Test on the Render URL (register 18+, chat, gift, hotel, video
   call) — only then share the link with people.
5. Live data (users, wallets, messages) still lives only in the
   Muse artifact — Step 0 backup is still missing; no live user
   data has moved and it cannot move until that backup exists.

## Licence

No LICENCE file is included. The code is Anton Schmid's property
(founder/owner of Edie chatt). The GitHub repo is Public as created,
but that is not an open-source licence grant — add a LICENCE file
only if Anton decides to open-source it.
