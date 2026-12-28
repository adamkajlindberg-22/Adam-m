/** Draws every icon from the same sun over the same horizon. Run with `node assets/make.mjs`. */
import { createRequire } from "node:module";
import { join } from "node:path";

const here = import.meta.dirname;
const sharp = createRequire(join(here, "../../../packages/server/package.json"))("sharp");
const FOREST = "#10201C";
/** `scale` is how much of the square the sun may fill. Android cuts away everything outside a circle in the middle. */
const draw = ({ ground, sun, line, scale = 1 }) => {
  const at = (32 - 32 * scale) / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="1024" height="1024">${ground ? `<path fill="${ground}" d="M0 0h32v32H0z"/>` : ""}<g transform="translate(${at} ${at + (ground ? 0 : 0.6)}) scale(${scale})"><path fill="${sun}" d="M8 20a8 8 0 0 1 16 0z"/><path fill="${line}" d="M4 20h24v1.500H4z"/></g></svg>`);
};
const files = {
  "icon.png": [{ ground: FOREST, sun: "#C79A6B", line: "#E6ECEE" }, 1024],
  "icon-dark.png": [{ sun: "#C79A6B", line: "#E6ECEE" }, 1024],
  "icon-tinted.png": [{ ground: "#000", sun: "#B4B4B4", line: "#fff" }, 1024],
  "android.png": [{ sun: "#C79A6B", line: "#E6ECEE", scale: 0.62 }, 1024],
  "android-one-colour.png": [{ sun: "#fff", line: "#fff", scale: 0.62 }, 1024],
  "splash-light.png": [{ sun: "#C79A6B", line: "#10201C" }, 512],
  "splash-dark.png": [{ sun: "#C79A6B", line: "#E6ECEE" }, 512],
  "notice.png": [{ sun: "#fff", line: "#fff" }, 96],
};
for (const [name, [how, size]] of Object.entries(files)) {
  const picture = sharp(draw(how)).resize(size, size);
  // The App Store takes no icon with see-through parts.
  await (how.ground ? picture.flatten({ background: how.ground }).removeAlpha() : picture).png({ compressionLevel: 9 }).toFile(join(here, name));
}
