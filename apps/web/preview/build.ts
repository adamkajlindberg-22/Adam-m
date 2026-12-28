/**
 * Packs the same pages into one folder that needs no server, for a private test link.
 * Output: preview/dist (ignored by git, because it holds the real listings and pictures).
 */
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { texts } from "@ljuset/i18n";
import { toParts } from "./parts";
import { lightScript } from "../lib/light-script";
import { buildPortal, englishOf, shortPortal, translatePortal, type DocumentPage, type Library, type Picture } from "@ljuset/domain";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "preview/dist");
const data = join(root, "../../.data");
const LARGE = 1600;
const SMALL = 960;

const json = async (file: string) => JSON.parse(await readFile(join(data, file), "utf8"));
/** Written by `pnpm portal dump .data/library.json`. */
const stored: Library = await json("library.json");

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
  define: { "process.env.NEXT_PUBLIC_ASSET_BASE": '"./"', "process.env.NEXT_PUBLIC_PREVIEW": '"1"', "process.env.NODE_ENV": '"production"', LINK_ADDRESS: JSON.stringify(process.env.LINK_ADDRESS ?? "") },
  alias: { "next/link": join(root, "preview/link.tsx"), "next/navigation": join(root, "preview/navigation.ts"), "@": root },
  logLevel: "warning",
});

const portal = buildPortal({ ...stored, documents: {} }, ENTRANCE);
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
async function shorten<P extends Pick<Picture, "path" | "widths">>(p: P): Promise<P> {
  let next = renamed.get(p.path);
  if (!next) {
    const widths = [...new Set([...(opening.has(p.path) ? [largest(p.widths, SMALL)] : []), largest(p.widths, LARGE)])];
    next = { path: String(renamed.size + 1).padStart(3, "0"), widths };
    renamed.set(p.path, next);
    for (const w of widths) {
      files.push(`${next.path}-${w}.webp`);
      await cp(join(data, "files/media", `${p.path}-${w}.webp`), join(out, "media", files.at(-1)!));
    }
  }
  return { ...p, ...next };
}
const media: Library["media"] = {};
for (const [id, { path, widths, width, height, blur, mark, declared }] of Object.entries(stored.media)) media[id] = await shorten({ path, widths, width, height, blur, ...(mark ? { mark } : {}), ...(declared ? { declared } : {}) });
// The documents stay at Mäklarringen: the link has room for the pictures only.
const library: Library = { ...stored, media, documents: {} };
const shown = buildPortal(library, ENTRANCE);
for (const dir of ["fonts", "map", "vendor"]) await cp(join(root, "public", dir), join(out, dir), { recursive: true });
const { say } = texts("sv");
const short = shortPortal(shown);
const both = { sv: short, en: translatePortal(short, englishOf(library, OVERRIDES_IN_ENGLISH)) };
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
<meta name="claude:search" content="Testversion av bostadsportalen Ljuset hemma för fastighetsmäklaren Adam Lindberg. Visar ${portal.homes.length} bostäder med objektssidor, film, planritningar och karta, kalkyler för köp och försäljning, Föreningskollen, jämförelse, fem områden med statistik och en AI-concierge som svarar med källa. Ägaren öppnar Studion i samma länk: bostäder, bildredigerare, regi, texter, film, säljarens godkännande, kunder, visningsläge, kunskap och regler, och kan se portalen med en påhittad kunds ögon. Finns på svenska och engelska, i ljust och mörkt läge.">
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
/** What goes into the link's data store, one file per row. Written there by hand, see the README. */
const words: Record<string, DocumentPage[]> = await json("pages.json");
const rows: Record<string, object> = {
  "studio/reads": { reads: Object.fromEntries(Object.entries(stored.documents).flatMap(([id, d]) => (d.read && d.read === d.hash ? [[id, d.report ? { report: { ...d.report, documentId: id } } : {}]] : []))) },
  ...Object.fromEntries(Object.entries(words).map(([id, pages]) => [`studio/pages-${id}`, { pages }])),
  ...Object.fromEntries(Object.entries(toParts(library)).map(([part, row]) => [`studio/${part}`, row])),
  "shown/sv": { portal: both.sv },
  "shown/en": { portal: both.en },
};
await rm(join(data, "link"), { recursive: true, force: true });
/** The app on trial has everything a client is shown, since it has nobody to ask for more. */
const reports = (rows["studio/reads"] as { reads: Record<string, object> }).reads;
const whole = { ...shown, homes: shown.homes.map((h) => ({ ...h, documents: h.documents.map((d) => (reports[d.id] ? { ...d, read: true, ...reports[d.id] } : d)) })) };
await writeFile(join(data, "app-portal.js"), `globalThis.PORTAL=${JSON.stringify({ sv: whole, en: translatePortal(whole, englishOf(library, OVERRIDES_IN_ENGLISH)) })}`);
for (const [path, row] of Object.entries(rows)) {
  const file = join(data, "link", `${path}.json`);
  const text = JSON.stringify(row);
  if (text.length > 240_000) throw new Error(`${path} is ${text.length} characters, and the store takes 256 KB`);
  await mkdir(join(file, ".."), { recursive: true });
  await writeFile(file, text);
}
let bytes = 0;
for (const file of files) bytes += (await stat(join(out, "media", file))).size;
console.log(`${files.length} pictures, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
