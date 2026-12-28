/** Builds the app for a browser with made-up homes in it, and serves it. */
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { makePortal } from "./portal.mjs";

const root = join(import.meta.dirname, "..");
const [made, out] = [join(root, "dist/e2e-portal"), join(root, "dist/e2e")];
await rm(made, { recursive: true, force: true });
await makePortal(made);
execFileSync(join(root, "demo/build.sh"), [join(made, "portal.js"), join(made, "media"), out], { stdio: ["ignore", "ignore", "inherit"] });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".ttf": "font/ttf" };
createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
  const file = join(out, path);
  // Whatever is not a file is a page inside the app, as when it is opened again where someone left off.
  const send = file.startsWith(out) && existsSync(file) && statSync(file).isFile() ? file : join(out, "index.html");
  response.writeHead(200, { "content-type": TYPES[extname(send)] ?? "application/octet-stream", "cache-control": "no-store" });
  createReadStream(send).pipe(response);
}).listen(Number(process.env.PORT ?? 3310), "127.0.0.1");
