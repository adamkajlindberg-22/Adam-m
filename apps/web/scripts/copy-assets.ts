/** Fonts and the map worker are served from our own address, so no visitor data reaches a third party. */
import { cp, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const pub = resolve(import.meta.dirname, "../public");
const pkg = (name: string) => dirname(require.resolve(`${name}/package.json`));

await mkdir(join(pub, "fonts"), { recursive: true });
await mkdir(join(pub, "vendor"), { recursive: true });
for (const set of ["latin", "latin-ext"]) {
  await cp(join(pkg("@fontsource/instrument-serif"), `files/instrument-serif-${set}-400-normal.woff2`), join(pub, `fonts/serif-${set}.woff2`));
  await cp(join(pkg("@fontsource-variable/instrument-sans"), `files/instrument-sans-${set}-wght-normal.woff2`), join(pub, `fonts/sans-${set}.woff2`));
}
for (const [file, name] of [["maplibre-gl-worker.mjs", "maplibre-gl-worker.js"], ["maplibre-gl.css", "maplibre-gl.css"]] as const) {
  await cp(join(pkg("maplibre-gl"), "dist", file), join(pub, "vendor", name));
}
