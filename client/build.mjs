// Standalone client bundler (replaces @hatch/space-sdk/build).
// Bundles client/index.html -> client/dist/ with Tailwind, production mode.
import { cp, rm } from "node:fs/promises";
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
  naming: { asset: "assets/[name]-[hash].[ext]", chunk: "assets/[name]-[hash].[ext]", entry: "[name].[ext]" },
  plugins: [tailwindPlugin],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("build:client failed");
}
// Static PWA manifest next to the built client.
await cp("./client/public/manifest.webmanifest", `${OUTDIR}/manifest.webmanifest`).catch(() => {});
console.log("build:client ok ->", OUTDIR);
