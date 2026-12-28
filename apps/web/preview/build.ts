/**
 * Packs the same pages into one folder that needs no server, for a private test link.
 * Output: preview/dist (ignored by git, because it holds the real listings and pictures).
 */
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { ENTRANCE, LISTING_OVERRIDES, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { texts } from "@ljuset/i18n";
import { lightScript } from "../lib/light-script";
import { buildPortal, translatePortal, type Picture, type StoredPicture } from "@ljuset/domain";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "preview/dist");
const data = join(root, "../../packages/domain/src/fixtures/private");
const LARGE = 1600;
const SMALL = 960;

const json = async (file: string) => JSON.parse(await readFile(join(data, file), "utf8"));
const media: Record<string, StoredPicture> = await json("media.json");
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

/** Short names and one size for most pictures keep the number of files low. What opens a page gets a small one too. */
const files: string[] = [];
const renamed = new Map<string, Pick<Picture, "path" | "widths">>();
const opening = new Set([...portal.homes.map((h) => h.hero.path), ...pathsIn(portal.entrance)]);
function pathsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(pathsIn);
  if (!value || typeof value !== "object") return [];
  const own = "path" in value && "widths" in value ? [value.path as string] : [];
  return [...own, ...Object.values(value).flatMap(pathsIn)];
}
const largest = (widths: number[], limit: number) => widths.filter((w) => w <= limit).at(-1) ?? widths[0]!;
async function shorten(p: Picture) {
  let next = renamed.get(p.path);
  if (!next) {
    const widths = [...new Set([...(opening.has(p.path) ? [largest(p.widths, SMALL)] : []), largest(p.widths, LARGE)])];
    next = { path: String(renamed.size + 1).padStart(3, "0"), widths };
    renamed.set(p.path, next);
    for (const w of widths) {
      files.push(`${next.path}-${w}.webp`);
      await cp(join(root, "public/media", `${p.path}-${w}.webp`), join(out, "media", files.at(-1)!));
    }
  }
  return next;
}
async function walk(value: unknown, done = new Set<unknown>()): Promise<void> {
  if (!value || typeof value !== "object" || done.has(value)) return;
  done.add(value);
  if ("path" in value && "widths" in value) Object.assign(value, await shorten(value as Picture));
  for (const v of Object.values(value)) await walk(v, done);
}
// A copy without shared objects, so that no picture is renamed twice.
const shown = JSON.parse(JSON.stringify(portal)) as typeof portal;
await walk(shown);
for (const dir of ["fonts", "map", "vendor"]) await cp(join(root, "public", dir), join(out, dir), { recursive: true });
const { say } = texts("sv");
const both = { sv: shown, en: translatePortal(shown, { ...OVERRIDES_IN_ENGLISH, ...(await json("en.json")) }) };
await writeFile(join(out, "portal.js"), `window.PORTAL=${JSON.stringify(both)}`);
await writeFile(
  join(out, "index.html"),
  `<!DOCTYPE html>
<html lang="sv" data-light="day">
<head>
<meta charset="utf-8">
<title>${say.brand}, ${say.agent}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="claude:search" content="Testversion av bostadsportalen Ljuset hemma för fastighetsmäklaren Adam Lindberg. Visar ${portal.homes.length} bostäder med annonskort, objektssidor, planritningar, film genom rummen, karta, månadskalkyl och jämförelse. Finns på svenska och engelska, i ljust och mörkt läge eller i ett ljus som följer dagen i Stockholm.">
<script>${lightScript}</script>
<link rel="stylesheet" href="./app.css">
<script src="./portal.js"></script>
<script type="module" src="./app.js"></script>
</head>
<body>
<a href="#innehall" class="skip" onclick="event.preventDefault();var m=document.getElementById('innehall');if(m){m.tabIndex=-1;m.focus()}">${say.skip}</a>
<div id="app"></div>
</body>
</html>
`,
);
let bytes = 0;
for (const file of files) bytes += (await stat(join(out, "media", file))).size;
console.log(`${files.length} pictures, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
