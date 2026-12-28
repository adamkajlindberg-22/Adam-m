import type { Bilingual } from "../listings/types";

/** A place in a picture, in percent from its left and top edges. */
export type Spot = [number, number];
/** Left, top, width and height, in percent. */
export type Box = [number, number, number, number];

/** Light and colour. Every value goes from -100 to 100, and nothing is no change. */
export interface Light {
  exposure?: number;
  contrast?: number;
  highlights?: number;
  shadows?: number;
  warmth?: number;
  tint?: number;
  saturation?: number;
}
export const LIGHT_KEYS = ["exposure", "shadows", "highlights", "contrast", "warmth", "tint", "saturation"] as const satisfies readonly (keyof Light)[];

/** Straight lines and a tighter cut. A picture can never be pulled wider or taller, so no room grows. */
export interface Shape {
  /** Quarter turns, clockwise. */
  turn?: 0 | 90 | 180 | 270;
  /** Degrees, clockwise. */
  tilt?: number;
  /** How much upright lines lean together, and level ones. */
  vertical?: number;
  horizontal?: number;
  /** The bulge or pinch of the lens. */
  lens?: number;
  /** What is kept, in percent of the straightened picture. */
  crop?: Box;
}

export type HiddenKind = "face" | "photo" | "plate" | "name";
/** Something that belongs to a person and not to the home. */
export interface Hidden {
  id: string;
  kind: HiddenKind;
  box: Box;
}

/** Another colour on a wall. The light, the shadows and every mark on the wall stay as they are. */
export interface Paint {
  id: string;
  area: Spot[];
  colour: string;
  /** Tapped where the colour came on something that is not wall, or did not reach. */
  fix?: Spot[];
}

/** A day picture in evening light. */
export interface Dusk {
  where: "outside" | "inside";
  strength: number;
  /** Windows, marked by hand: lit from within when seen from outside, dark blue when seen from inside. */
  windows: Spot[][];
}

export type ModelTool = "furnish" | "possibility";
export const FURNISH_STYLES = ["nordic", "classic", "warm", "family"] as const;
export type FurnishStyle = (typeof FURNISH_STYLES)[number];
/** What a picture model has made. Only the marked area is taken from it; all else is the original. */
export interface Made {
  tool: ModelTool;
  area: Box;
  /** Our own copy of what the model gave. It is never served to anyone. */
  file: string;
  style?: FurnishStyle;
  /** What the picture shows that is not there, in Adam's words. It goes into the label. */
  says?: Bilingual;
  /** Made by the stand-in and not by a real model. Such a picture can never be shown to a visitor. */
  test?: boolean;
}

/** Words on the picture: the name of a room, a measure between two points, or a line of text. */
export interface TextMark {
  id: string;
  kind: "room" | "measure" | "note";
  text: string;
  at: Spot;
  to?: Spot;
}

/**
 * What has been done to a picture, as steps that are carried out on the original every time. The original is never
 * written to. Places are given in the original, except for the words, which lie on the finished picture.
 */
export interface Recipe {
  hide?: Hidden[];
  made?: Made;
  paint?: Paint[];
  dusk?: Dusk;
  light?: Light;
  shape?: Shape;
  texts?: TextMark[];
}
export type RecipeStep = keyof Recipe;
export const STEPS = ["hide", "made", "paint", "dusk", "light", "shape", "texts"] as const satisfies readonly RecipeStep[];

/** Empty steps and zeros say nothing, and are left out so that two recipes that do the same are the same. */
export function tidy(recipe: Recipe): Recipe {
  const next: Recipe = {};
  if (recipe.hide?.length) next.hide = recipe.hide;
  if (recipe.made) next.made = recipe.made;
  if (recipe.paint?.length) next.paint = recipe.paint;
  if (recipe.dusk && recipe.dusk.strength > 0) next.dusk = recipe.dusk;
  const light = Object.fromEntries(Object.entries(recipe.light ?? {}).filter(([, v]) => v)) as Light;
  if (Object.keys(light).length) next.light = light;
  const { crop, ...lines } = recipe.shape ?? {};
  const whole = !crop || (crop[0] <= 0 && crop[1] <= 0 && crop[2] >= 100 && crop[3] >= 100);
  const shape: Shape = { ...(Object.fromEntries(Object.entries(lines).filter(([, v]) => v)) as Shape), ...(whole ? {} : { crop }) };
  if (Object.keys(shape).length) next.shape = shape;
  const texts = recipe.texts?.filter((t) => t.text.trim());
  if (texts?.length) next.texts = texts;
  return next;
}
export const isUntouched = (recipe: Recipe) => Object.keys(tidy(recipe)).length === 0;
export const stepsIn = (recipe: Recipe): RecipeStep[] => STEPS.filter((s) => tidy(recipe)[s] !== undefined);

/** What must stand on the picture wherever it goes. */
export interface PictureLabel extends Bilingual {
  /** A model has made part of it, which has to be said in so many words. */
  ai: boolean;
}

/** These steps show a home that is not there. Everything else shows the home as it is. */
const SHOWS_SOMETHING_ELSE = ["made", "paint", "dusk"] as const satisfies readonly RecipeStep[];
export const needsLabel = (recipe: Recipe): boolean => SHOWS_SOMETHING_ELSE.some((s) => tidy(recipe)[s] !== undefined);

/**
 * The label follows from what was done. Nobody writes it, and so nobody can leave it out or make it milder.
 * The same rule stands in the database, which refuses a version that needs a label and has none.
 */
export function labelOf(recipe: Recipe): PictureLabel | undefined {
  const { made, paint, dusk } = tidy(recipe);
  const parts: Bilingual[] = [];
  if (made?.tool === "furnish") parts.push({ sv: "möblerna finns inte på plats", en: "the furniture is not there in reality" });
  if (made?.tool === "possibility") parts.push(made.says?.sv ? { sv: `visar en möjlighet, ${lower(made.says.sv)}`, en: `shows a possibility, ${lower(made.says.en || made.says.sv)}` } : { sv: "visar en möjlighet som inte är utförd", en: "shows a possibility that has not been carried out" });
  if (paint) parts.push({ sv: "väggarna har en annan färg i verkligheten", en: "the walls have another colour in reality" });
  if (dusk) parts.push({ sv: "dagsbild som gjorts om till kväll", en: "a daytime picture turned into evening" });
  if (!parts.length) return undefined;
  const joined = (l: "sv" | "en") => parts.map((p) => p[l]).join("; ");
  return { sv: joined("sv"), en: joined("en"), ai: !!made };
}
const lower = (s: string) => {
  const t = s.trim().replace(/[.!]+$/, "");
  // A name or an abbreviation keeps its capital.
  return /^\p{Lu}(?:\p{Lu}|\S*\d)/u.test(t) ? t : t.charAt(0).toLocaleLowerCase("sv") + t.slice(1);
};

/** One saved state of a picture. Versions are only ever added. */
export interface PictureVersion {
  id: string;
  /** The picture it was made from. */
  of: string;
  /** Which file that picture was then. If the source has put in another since, this version is out of date. */
  base: string;
  recipe: Recipe;
  at: string;
  /** Who made it. */
  by: string;
  label?: PictureLabel;
  test?: boolean;
}
export const VERSION = "V-";

/** What a picture model has given. Never shown as it is: a recipe lays it over the original. */
export interface ModelResult {
  id: string;
  of: string;
  made: Omit<Made, "file" | "test">;
  test: boolean;
  /** Which model it was, for the log. */
  model: string;
  /** Our own copy, in a folder that no page reaches. */
  path: string;
  at: string;
  by: string;
}
