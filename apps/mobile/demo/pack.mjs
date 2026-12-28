/**
 * Packs the app's web version into one folder that needs no server and can lie under any address, with a portal in it.
 * It is for trying the app without a phone, and for the tests. Nothing of it is in the app itself.
 *
 *   EXPO_PUBLIC_DEMO=1 expo export --platform web --output-dir dist/web
 *   node demo/pack.mjs <a file that sets globalThis.PORTAL> <the pictures it names> <where to> [frame]
 *
 * With "frame" the first page shows the app in a phone on a wide screen, with a choice of who is holding it.
 */
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const web = resolve(import.meta.dirname, "../dist/web");
const [portal, media, to] = process.argv.slice(2, 5).map((p) => resolve(p));
const framed = process.argv[5] === "frame";
if (!to) throw new Error("Say where the portal and its pictures are, and where to put the packed app.");
await rm(to, { recursive: true, force: true });
await mkdir(to, { recursive: true });

const files = (await readdir(web, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(web.length));
/** Short names, since the long ones have signs in them that not every server takes. */
const names = new Map();
for (const f of files) if (f.startsWith("/_expo/") || f.startsWith("/assets/")) names.set(f, `${f.startsWith("/_expo/") ? "js" : "a"}/${names.size + 1}${extname(f)}`);
await mkdir(join(to, "js"));
await mkdir(join(to, "a"));
const used = new Set();
for (const [f, name] of names) {
  if (!f.endsWith(".js")) continue;
  // The address in the browser changes as the app is used, so every file is found from where the page began.
  const text = (await readFile(join(web, f), "utf8")).replaceAll(/"(\/(?:_expo|assets)\/[^"]+)"/g, (whole, path) => {
    const short = names.get(decodeURI(path));
    if (short) used.add(short);
    return short ? `(globalThis.APP_AT+"${short}")` : whole;
  });
  await writeFile(join(to, name), text);
}
for (const [f, name] of names) if (used.has(name) && !f.endsWith(".js")) await cp(join(web, f), join(to, name));

const page = (await readFile(join(web, "index.html"), "utf8")).replaceAll(/<!--.*?-->/gs, "");
const scripts = [...page.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map((m) => names.get(decodeURI(m[1])));
await writeFile(
  join(to, framed ? "app.html" : "index.html"),
  `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<title>Ljuset hemma, appen på prov</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<style>
html, body { height: 100%; margin: 0; background: #10201C; }
body { overflow: hidden; }
#root { display: flex; height: 100%; }
</style>
<script>
globalThis.APP_AT = new URL(".", location.href).href;
</script>
<script src="./portal.js"></script>
${scripts.map((s) => `<script src="./${s}" defer></script>`).join("\n")}
</head>
<body>
<div id="root"></div>
<script>
// The app opens on its first page, whatever the folder is called. A link inside it can be given after the #.
try { history.replaceState(null, "", location.hash.startsWith("#/") ? location.hash.slice(1) : "/"); } catch {}
</script>
</body>
</html>
`,
);
if (framed) {
  const codes = await readFile(resolve(import.meta.dirname, "../../../packages/domain/src/demo/codes.ts"), "utf8");
  const code = (name) => new RegExp(`${name}: "([a-z0-9]{26})"`).exec(codes)[1];
  await writeFile(join(to, "index.html"), (await readFile(resolve(import.meta.dirname, "frame.html"), "utf8")).replace('"KEY"', `"${code("key")}"`).replace('"VIEWING"', `"${code("viewing")}"`));
}
await cp(portal, join(to, "portal.js"));
await cp(media, join(to, "media"), { recursive: true });
console.log(`${names.size} files of the app, in ${to}`);
