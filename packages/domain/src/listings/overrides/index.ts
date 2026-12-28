import type { ListingOverride } from "../types";
import a from "./OBJ26656_2140422764.json";
import b from "./OBJ26656_2018908739.json";
import c from "./OBJ5NKGDCR38222RB9WBP.json";
import d from "./OBJ5PV6J7Z3822ZCVHRBF.json";
import e from "./OBJ5QD2XC33822HQSCXB4.json";
import english from "./en.json";
import entrance from "./entrance.json";

/** What Adam's layer starts from. `pnpm portal seed` puts it in the database once, and from then on the Studio edits it there. */
export const LISTING_OVERRIDES = [a, b, c, d, e] as unknown as ListingOverride[];

export interface EntranceShot {
  listing: string;
  media: string;
  /** Point that must stay in view, in percent. */
  focus: [number, number];
  zoom?: number;
}
export interface Entrance {
  lights: Record<"dawn" | "day" | "dusk" | "night", EntranceShot>;
  /** `door` is the opening in the first picture, in percent: x, y, width, height. */
  threshold: { listing: string; from: string; door: [number, number, number, number]; to: string; toFocus: [number, number] };
  rooms: { front: string; back: string; facts: ("price" | "size" | "place")[] }[];
}
export const ENTRANCE = entrance as unknown as Entrance;

/** Our own picture texts and room names in English. What the source writes is translated beside the import, out of git. */
export const OVERRIDES_IN_ENGLISH: Record<string, string> = english;
