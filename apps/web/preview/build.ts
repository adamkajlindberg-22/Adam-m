/**
 * Packs the same pages into one folder that needs no server, for a private test link.
 * Output: preview/dist (ignored by git, because it holds the real listings and pictures).
 */
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { ENTRANCE, LISTING_OVERRIDES } from "@ljuset/domain/overrides";
import { sv } from "@ljuset/i18n";
import { lightScript } from "../lib/light-script";
import type { Picture } from "../lib/model";
import { buildPortal, type StoredPicture } from "../lib/portal";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "preview/dist");
const data = join(root, "../../packages/domain/src/fixtures/private");
const WIDTHS = [960, 1600];

const json = async (file: string) => JSON.parse(await readFile(join(data, file), "utf8"));
const media: Record<string, StoredPicture> = await json("media.json");
for (const p of Object.values(media)) {
  const kept = p.widths.filter((w) => WIDTHS.includes(w));
  p.widths = kept.length ? kept : [p.widths.at(-1)!];
}
const portal = buildPortal(await json("store.json"), media, LISTING_OVERRIDES, ENTRANCE);

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "media"), { recursive: true });

await build({
  entryPoints: { app: join(root, "preview/main.tsx") },
  outdir: out,
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  target: ["chrome117", "safari17.4"],
  jsx: "automatic",
  define: { "process.env.NEXT_PUBLIC_ASSET_BASE": '"./"', "process.env.NEXT_PUBLIC_PREVIEW": '"1"', "process.env.NODE_ENV": '"production"' },
  alias: { "next/link": join(root, "preview/link.tsx"), "@": root },
  logLevel: "warning",
});

const used = new Set<string>();
const collect = (value: unknown): void => {
  if (Array.isArray(value)) value.forEach(collect);
  else if (value && typeof value === "object") {
    const p = value as Partial<Picture>;
    if (p.path && p.widths) for (const w of p.widths) used.add(`${p.path}-${w}.webp`);
    Object.values(value).forEach(collect);
  }
};
collect(portal);
for (const file of used) await cp(join(root, "public/media", file), join(out, "media", file));
for (const dir of ["fonts", "map", "vendor"]) await cp(join(root, "public", dir), join(out, dir), { recursive: true });
await writeFile(join(out, "portal.js"), `window.PORTAL=${JSON.stringify(portal)}`);
await writeFile(
  join(out, "index.html"),
  `<!DOCTYPE html>
<html lang="sv" data-light="day">
<head>
<meta charset="utf-8">
<title>${sv.brand}, ${sv.agent}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="claude:search" content="Testversion av bostadsportalen Ljuset hemma för fastighetsmäklaren Adam Lindberg. Visar ${portal.homes.length} bostäder med annonskort, objektssidor, planritningar, karta, månadskalkyl och jämförelse, i ett ljus som följer dagen i Stockholm.">
<script>${lightScript}</script>
<link rel="stylesheet" href="./app.css">
<script src="./portal.js"></script>
<script type="module" src="./app.js"></script>
</head>
<body>
<a href="#innehall" class="skip" onclick="event.preventDefault();var m=document.getElementById('innehall');if(m){m.tabIndex=-1;m.focus()}">${sv.skip}</a>
<div id="app"></div>
</body>
</html>
`,
);
let bytes = 0;
for (const file of used) bytes += (await stat(join(out, "media", file))).size;
console.log(`${used.size} pictures, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
