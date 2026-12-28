import { fail, flag, id, isRecord, list, number, object, oneOf, text, type Reader } from "../library/read";
import { MOVES, PACE, type Direction } from "./direction";
import { RefusedError, refusalOf } from "./limits";
import { FURNISH_STYLES, tidy, type Box, type Made, type Recipe, type Spot } from "./recipe";

const percent = number(-0.01, 100.01);
const spot: Reader<Spot> = (v, p) => (Array.isArray(v) && v.length === 2 ? [percent(v[0], p), percent(v[1], p)] : fail(p));
const box: Reader<Box> = (v, p) => {
  if (!Array.isArray(v) || v.length !== 4) return fail(p);
  const [x, y, w, h] = v.map((n) => percent(n, p)) as Box;
  return w > 0 && h > 0 && x + w <= 100.02 && y + h <= 100.02 ? [x, y, w, h] : fail(p);
};
const area: Reader<Spot[]> = (v, p) => {
  const spots = list(spot, 60)(v, p);
  return spots.length >= 3 ? spots : fail(p);
};
const amount = number(-100, 100);
const colour: Reader<string> = (v, p) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fail(p));
const quarter: Reader<0 | 90 | 180 | 270> = (v, p) => ([0, 90, 180, 270].includes(v as number) ? (v as 0) : fail(p));
const both = object({ sv: text(300), en: text(300) }, ["sv", "en"]);

const madeOf = { tool: oneOf("furnish", "possibility"), area: box, style: oneOf(...FURNISH_STYLES), says: both };
/** What is asked of a model, before it has made anything. */
export const readWish = object(madeOf, ["tool", "area"]) as Reader<Omit<Made, "file" | "test">>;

const recipe = object(
  {
    hide: list(object({ id, kind: oneOf("face", "photo", "plate", "name"), box }, ["id", "kind", "box"]), 30),
    made: object({ ...madeOf, file: id, test: flag }, ["tool", "area", "file"]),
    paint: list(object({ id, area, colour, fix: list(spot, 30) }, ["id", "area", "colour"]), 12),
    dusk: object({ where: oneOf("outside", "inside"), strength: number(0, 100), windows: list(area, 40) }, ["where", "strength", "windows"]),
    light: object({ exposure: amount, contrast: amount, highlights: amount, shadows: amount, warmth: amount, tint: amount, saturation: amount }, []),
    shape: object({ turn: quarter, tilt: number(-10, 10), vertical: number(-30, 30), horizontal: number(-30, 30), lens: number(-30, 30), crop: box }, []),
    texts: list(object({ id, kind: oneOf("room", "measure", "note"), text: text(120), at: spot, to: spot }, ["id", "kind", "text", "at"]), 20),
  },
  [],
);

/** Reads a recipe field by field, and says no to one that would show another home. */
export const readRecipe: Reader<Recipe> = (v, p) => {
  if (!isRecord(v)) return fail(p);
  const clean = tidy(recipe(v, p) as Recipe);
  const no = refusalOf(clean);
  if (no) throw new RefusedError(no);
  return clean;
};

const move = oneOf(...MOVES);
export const readDirection: Reader<Direction> = object(
  { light: oneOf("dawn", "day", "dusk", "night"), opening: move, shots: list(object({ media: id, move }, ["media", "move"]), 60), seconds: number(PACE.fastest, PACE.slowest) },
  [],
);
