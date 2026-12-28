/**
 * Puts the website and the app to try into one folder for GitHub Pages, where it is open to everyone. The website opens
 * at the address itself. Two things in the private link are not for everyone and are left out here: what the agent has
 * still to settle about his listings, and the words of the associations' documents, since they name private people.
 *
 *   pnpm --filter @ljuset/web preview:pages <the address of the site> [where to]
 */
import { createCipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { buildPortal, type Library, type ListingOverride } from "@ljuset/domain";
import { TRY_CODES } from "@ljuset/domain/demo/codes";
import { ENTRANCE } from "@ljuset/domain/overrides";
import { themeCss } from "@ljuset/design";
import { lightScript } from "../../lib/light-script";
import type { Opens } from "./texts";

const root = resolve(import.meta.dirname, "../..");
const data = join(root, "../../.data");
const [address, to = join(data, "pages")] = process.argv.slice(2);
if (!address?.endsWith("/")) throw new Error("Say which address the site has, with a / at the end.");
const out = resolve(to);
const base = new URL(address).pathname;

const files = new Map<string, Buffer | string>();
async function take(from: string, under: string) {
  for (const f of await readdir(from, { recursive: true, withFileTypes: true })) if (f.isFile()) files.set(under + relative(from, join(f.parentPath, f.name)), await readFile(join(f.parentPath, f.name)));
}
/** One page may be changed on its way. It has to have what is changed. */
function change(path: string, ...changes: [string | RegExp, string][]) {
  let text = String(files.get(path));
  for (const [a, b] of changes) {
    if (typeof a === "string" ? !text.includes(a) : !a.test(text)) throw new Error(`${path} has no ${a}`);
    text = text.replace(a, () => b);
  }
  files.set(path, text);
}
const script = async (name: string) =>
  (await build({ entryPoints: [join(import.meta.dirname, `${name}.ts`)], bundle: true, minify: true, format: "iife", target: ["chrome117", "safari17.4"], write: false, logLevel: "warning" })).outputFiles[0]!.text;
const json = async (path: string) => JSON.parse(await readFile(join(data, path), "utf8")) as unknown;

await take(join(root, "preview/dist"), "");
await take(join(data, "app"), "app/");
const { homes } = buildPortal({ ...((await json("library.json")) as Library), documents: {} }, ENTRANCE);
const known = ({ address, slug, id }: (typeof homes)[number]) => ({ address, slug, id });
const opens: Opens = { home: known(homes[0]!), other: known(homes[1] ?? homes[0]!), ...TRY_CODES };

/* ---- What the store begins with ---- */

const { edits } = (await json("link/studio/edits.json")) as { edits: ListingOverride[] };
const { reads } = (await json("link/studio/reads.json")) as { reads: Record<string, { report?: object }> };
const quiet = { sv: "Visas inte.", en: "Not shown." };
const rows: Record<string, unknown> = {
  "studio/edits": { edits: edits.map(({ questions: _, hidden, ...edit }) => ({ ...edit, ...(hidden ? { hidden: hidden.map((h) => ({ ...h, reason: quiet, settled: true })) } : {}) })) },
  "studio/reads": { reads: Object.fromEntries(Object.entries(reads).filter(([, r]) => r.report)) },
};
for (const name of ["shown/sv", "shown/en", "studio/source", "studio/pictures", "studio/english", "studio/own", "studio/profile", "studio/versions"]) rows[name] = await json(`link/${name}.json`);
files.set("rows.json", JSON.stringify({ version: createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16), rows }));
files.set("host.js", await script("host"));
files.set("minne.js", await script("minne"));

/* ---- The pages ---- */

process.env.NEXT_PUBLIC_ASSET_BASE = base;
const { fontCss } = await import("../../lib/font-css");
const styles = fontCss + themeCss() + (await readFile(join(root, "app/globals.css"), "utf8"));
/** For a while the version lay behind a lock, and a browser that has been there still has the worker that opened it. */
const farewell = `(function(){if(/^#nyckel=/.test(location.hash))history.replaceState(null,"",location.pathname);var s=navigator.serviceWorker;if(s&&s.controller&&/\\/sw\\.js$/.test(s.controller.scriptURL)){document.documentElement.hidden=true;s.getRegistrations().then(function(r){return Promise.all(r.map(function(x){return x.unregister()}))}).then(function(){location.reload()})}})()`;
const page = (title: string, css: string, body: string) => `<!DOCTYPE html>
<html lang="sv" data-light="day">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<script>${lightScript}</script>
<style>${css}</style>
</head>
<body>
${body}
</body>
</html>
`;
change("index.html", [/<meta name="claude:search"[^>]*>\n/, ""], ["<head>\n", `<head>\n<script>${farewell}</script>\n`], ['<script src="./portal.js">', '<script src="./host.js"></script>\n<script src="./portal.js">']);
change("app/index.html", [/<meta name="claude:search"[^>]*>\n/, ""], [/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, `<style>${fontCss}</style>`], ["</fieldset>\n", '</fieldset>\n<p><a href="../oversikt/" style="color:inherit">Till översikten</a></p>\n']);
/* A browser keeps a file for ten minutes. With the content in the address a new version is never mixed with the old one. */
const mark = (...paths: string[]) => paths.reduce((h, p) => h.update(files.get(p)!), createHash("sha256")).digest("hex").slice(0, 10);
const fresh = (at: string, ...named: string[]) => change(at, ...named.map((n): [RegExp, string] => [new RegExp(`(?<=["'])\\./${n.replace(".", "\\.")}(?=["'#])`, "g"), `./${n}?v=${mark(at.slice(0, at.lastIndexOf("/") + 1) + n)}`]));
fresh("index.html", "app.css", "host.js", "portal.js", "app.js");
const parts = [...files.keys()].filter((f) => f.startsWith("app/js/"));
const folder = `js-${mark(...parts)}/`;
let moved = 0;
for (const part of parts) {
  const text = String(files.get(part));
  moved += text.split('APP_AT+"js/').length - 1;
  files.delete(part);
  files.set(part.replace("js/", folder), text.replaceAll('APP_AT+"js/', () => `APP_AT+"${folder}`));
}
if (!moved) throw new Error("The app names its parts in another way.");
change("app/app.html", [/\.\/js\//g, `./${folder}`]);
fresh("app/app.html", "portal.js");
fresh("app/index.html", "app.html");
files.set("oversikt/index.html", page("Ljuset hemma", styles + (await readFile(join(import.meta.dirname, "overview.css"), "utf8")), `<script>window.OPENS=${JSON.stringify(opens).replaceAll("<", "\\u003c")}</script>\n<script>${await script("overview")}</script>`));
files.set("404.html", page("Sidan finns inte, Ljuset hemma", styles, `<main class="wrap" style="display:grid;align-content:center;justify-items:start;gap:1.5rem;min-height:100dvh"><h1>Sidan finns inte</h1><p class="lead">Adressen kan vara fel eller ha ändrats.</p><a class="action" href="${base}">Till startsidan</a><p class="soft" lang="en">There is no page here. The button leads to the first page.</p></main>`));
files.set("webb/index.html", `<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Ljuset hemma</title><script>location.replace("${base}"+location.hash)</script><a href="${base}">Ljuset hemma</a>\n`);
files.set(".nojekyll", "");
files.set("sw.js", `addEventListener("install",()=>skipWaiting());addEventListener("activate",(e)=>e.waitUntil(registration.unregister().then(()=>clients.matchAll({type:"window"})).then((all)=>all.forEach((c)=>c.navigate(c.url)))));\n`);
/* The old worker only knows a locked list of files, so it gets one where every page leads out from under it. */
const link = await readFile(join(data, "pages-key"), "utf8").then((s) => s.trim(), () => undefined);
if (link) {
  const key = Buffer.from(hkdfSync("sha256", Buffer.from(link, "base64url"), new Uint8Array(), "files", 32));
  const locked = (text: string) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    return Buffer.concat([iv, cipher.update(gzipSync(text)), cipher.final(), cipher.getAuthTag()]);
  };
  const way = { at: "ut", type: "text/html; charset=utf-8", packed: 1 };
  files.set("prov/ut.bin", locked(`<!DOCTYPE html><meta charset="utf-8"><title>Ljuset hemma</title><script>${farewell}</script>`));
  files.set("prov/index.bin", locked(JSON.stringify({ files: Object.fromEntries(["oversikt/index.html", "webb/index.html", "app/index.html"].map((p) => [p, way])) })));
}

await rm(out, { recursive: true, force: true });
let bytes = 0;
for (const [path, content] of files) {
  await mkdir(dirname(join(out, path)), { recursive: true });
  await writeFile(join(out, path), content);
  bytes += Buffer.byteLength(content);
}
console.log(`${files.size} files, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
