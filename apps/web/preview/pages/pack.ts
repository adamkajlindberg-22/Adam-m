/**
 * Puts the website and the app to try into one folder for GitHub Pages, behind a lock. Pages is open to everyone and so
 * is the repository, while the listings are not cleared for that yet. So every file is locked with AES-256-GCM, its name
 * says nothing, and the key is only in the link that is printed here. It is kept in .data, which git never sees.
 *
 *   pnpm --filter @ljuset/web preview:pages <the address of the site> [where to]
 */
import { randomBytes } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { buildPortal, type Library } from "@ljuset/domain";
import { TRY_CODES } from "@ljuset/domain/demo/codes";
import { ENTRANCE } from "@ljuset/domain/overrides";
import { themeCss } from "@ljuset/design";
import { lightScript } from "../../lib/light-script";
import { locksmith } from "./lock";
import type { Opens } from "./texts";
import type { Index } from "./vault";

const root = resolve(import.meta.dirname, "../..");
const data = join(root, "../../.data");
const here = import.meta.dirname;
const [address, to = join(data, "pages")] = process.argv.slice(2);
if (!address?.endsWith("/")) throw new Error("Say which address the site has, with a / at the end.");
const out = resolve(to);

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const PACKED = new Set([".html", ".js", ".css", ".json", ".ttf"]);

/* The key is made once, so that a link that has been given goes on working. */
const kept = join(data, "pages-key");
const link = await readFile(kept, "utf8").then((s) => s.trim(), async () => {
  const made = randomBytes(32).toString("base64url");
  await writeFile(kept, made, { mode: 0o600 });
  return made;
});
const { locked, nameFor } = locksmith(link);

const files = new Map<string, Buffer>();
async function take(from: string, under: string) {
  for (const f of await readdir(from, { recursive: true, withFileTypes: true })) if (f.isFile()) files.set(`${under}/${relative(from, join(f.parentPath, f.name))}`, await readFile(join(f.parentPath, f.name)));
}
/** One page may be changed on its way. It has to have what is changed. */
function change(path: string, ...changes: [string | RegExp, string][]) {
  let text = files.get(path)!.toString("utf8");
  for (const [a, b] of changes) {
    if (typeof a === "string" ? !text.includes(a) : !a.test(text)) throw new Error(`${path} has no ${a}`);
    text = text.replace(a, () => b);
  }
  files.set(path, Buffer.from(text));
}
const script = async (name: string) =>
  (await build({ entryPoints: [join(here, `${name}.ts`)], bundle: true, minify: true, format: "iife", target: ["chrome117", "safari17.4"], write: false, logLevel: "warning" })).outputFiles[0]!.text;
const read = (name: string) => readFile(join(here, name), "utf8");
const letters = async (at: string) => {
  process.env.NEXT_PUBLIC_ASSET_BASE = at;
  return (await import("../../lib/font-css")).fontCss;
};
const styles = await read("../../app/globals.css");
/** The letters of the locked page are the only ones that lie open, and every page can have them from there. */
const fonts = (await letters("@@")).replaceAll("@@", "../");

await take(join(root, "preview/dist"), "webb");
await take(join(data, "app"), "app");
const library = JSON.parse(await readFile(join(data, "library.json"), "utf8")) as Library;
const homes = buildPortal({ ...library, documents: {} }, ENTRANCE).homes;
const known = ({ address, slug, id }: (typeof homes)[number]) => ({ address, slug, id });
const opens: Opens = { home: known(homes[0]!), other: known(homes[1] ?? homes[0]!), ...TRY_CODES, ...(process.env.COSTS_ADDRESS ? { costs: process.env.COSTS_ADDRESS } : {}) };

const rows: Record<string, unknown> = {};
for (const dir of ["shown", "studio"]) for (const f of await readdir(join(data, "link", dir))) rows[`${dir}/${f.slice(0, -5)}`] = JSON.parse(await readFile(join(data, "link", dir, f), "utf8"));
const text = JSON.stringify(rows);
files.set("webb/rows.json", Buffer.from(JSON.stringify({ version: nameFor(Buffer.from(text)), rows })));
files.set("webb/host.js", Buffer.from(await script("host")));
change("webb/index.html", [/<meta name="claude:search"[^>]*>\n/, ""], ['<script src="./portal.js">', '<script src="./host.js"></script>\n<script src="./portal.js">']);
change("app/index.html", [/<meta name="claude:search"[^>]*>\n/, ""], [/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, `<style>${fonts}</style>`], ["</fieldset>\n", '</fieldset>\n<p><a href="../oversikt/" style="color:inherit">Till översikten</a></p>\n']);

const page = (title: string, css: string, body: string) => `<!DOCTYPE html>
<html lang="sv" data-light="day">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<script>${lightScript}</script>
<style>${css}</style>
</head>
<body>
${body}</body>
</html>
`;
files.set("oversikt/index.html", Buffer.from(page("Ljuset hemma", fonts + themeCss() + styles + (await read("overview.css")), `<script>window.OPENS=${JSON.stringify(opens).replaceAll("<", "\\u003c")}</script>\n<script>${await script("overview")}</script>\n`)));

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "prov"), { recursive: true });
const index: Index = { files: {} };
let bytes = 0;
for (const [path, content] of files) {
  const type = extname(path);
  const packed = PACKED.has(type);
  const at = nameFor(content);
  if (!TYPES[type]) throw new Error(`Nobody knows what ${path} is`);
  const written = locked(packed ? gzipSync(content, { level: 9 }) : content);
  index.files[path] = { at, type: TYPES[type], ...(packed ? { packed: 1 as const } : {}) };
  await writeFile(join(out, "prov", `${at}.bin`), written);
  bytes += written.length;
}
await writeFile(join(out, "prov/index.bin"), locked(gzipSync(JSON.stringify(index))));

/* What anyone can read. The letters are free, and nothing here says anything about a home. */
const gate = page("Ljuset hemma, testversion", (await letters("@@")).replaceAll("@@", new URL(address).pathname) + themeCss() + styles + (await read("gate.css")), `${await read("gate.html")}<script>${await script("gate")}</script>\n`);
await writeFile(join(out, "index.html"), gate);
await writeFile(join(out, "404.html"), gate);
await writeFile(join(out, "sw.js"), await script("sw"));
await writeFile(join(out, ".nojekyll"), "");
await cp(join(root, "public/fonts"), join(out, "fonts"), { recursive: true });
console.log(`${files.size} files, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
console.log(`${address}#nyckel=${link}`);
