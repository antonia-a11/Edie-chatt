// Standalone client bundler (replaces @hatch/space-sdk/build).
// Bundles client/index.html -> client/dist/ with Tailwind, production mode.
import { cp, mkdir, rm } from "node:fs/promises";
import tailwindPlugin from "bun-plugin-tailwind";

const OUTDIR = "./client/dist";
await rm(OUTDIR, { force: true, recursive: true });
const result = await Bun.build({
  entrypoints: ["./client/index.html"],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __HATCH_SPACE_PLATFORM_VERSION__: JSON.stringify(0),
  },
  // NOTE (banknote images, 11 Dec 2026): Bun emits JS-imported assets
  // (e.g. ./assets/edie-bankovka-10.png) as bare "./<name>-<hash>.<ext>"
  // URLs — the "assets/" directory is NOT part of the URL it writes into
  // the JS bundle — while the files themselves were written under
  // dist/assets/. The browser therefore asked for /edie-bankovka-10-*.png,
  // the server found no such file in dist/ and fell back to index.html, so
  // every banknote image (and the logo) came back as HTML and failed to
  // load on Render. Fix: emit assets flat in dist/ so the emitted URLs
  // match the files on disk. The server below also keeps an assets/
  // fallback, so either layout serves correctly.
  naming: { asset: "[name]-[hash].[ext]", chunk: "assets/[name]-[hash].[ext]", entry: "[name].[ext]" },
  plugins: [tailwindPlugin],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("build:client failed");
}
// Static PWA manifest + home-screen icons + service worker next to the
// built client, at stable URLs (/manifest.webmanifest, /icons/*.png,
// /sw.js) so Chrome's "Add to home screen" uses the owner's icon:
// a real phone, gold frame, neon-pink display, "Ediechat" in the centre.
await cp("./client/public/manifest.webmanifest", `${OUTDIR}/manifest.webmanifest`);
await cp("./client/public/sw.js", `${OUTDIR}/sw.js`);
await mkdir(`${OUTDIR}/icons`, { recursive: true });
for (const icon of ["icon-192.png", "icon-512.png", "icon-maskable-512.png"]) {
  await cp(`./client/src/assets/${icon}`, `${OUTDIR}/icons/${icon}`);
}
await cp("./client/icon-180.png", `${OUTDIR}/icon-180.png`);
console.log("build:client ok ->", OUTDIR);
