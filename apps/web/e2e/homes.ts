import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { buildPortal, shorten, type Entrance, type Home, type Library } from "@ljuset/domain";

const root = join(import.meta.dirname, "../../..");
const read = <T,>(file: string): T | undefined => (existsSync(join(root, file)) ? JSON.parse(readFileSync(join(root, file), "utf8")) : undefined);
const library = read<Library>(".data/library.json");
const entrance = read<Entrance>("packages/domain/src/listings/overrides/entrance.json")!;
/** The tests run against whatever the portal knows, so they hold no listing data themselves. */
export const listings: Home[] = library ? buildPortal(library, entrance).homes : [];
/** What a visitor without a key is shown of the same homes. */
export const short = listings.map(shorten);
export const needsMember = () => test.skip(!listings.length || !process.env.MEMBER_SESSION, "Needs listings and the portal's own database in DATABASE_URL.");
export const needsListings = () => test.skip(!listings.length, "Run `pnpm portal dump .data/library.json` first.");
const swedish = ["/", "/bostader", ...listings.map((l) => `/bostader/${l.slug}`), "/sparade", "/adam", "/kalkyler", "/kalkyler#byta", "/sa-gar-det-till", "/omraden", "/omraden/vaxholm", "/fraga", "/finns-inte"];
/** Every Swedish page in one light, and the pages with a layout of their own in the other light and language. */
export const visits = [
  ...swedish.map((path) => ({ path, look: "light", member: false })),
  ...["/en", "/en/bostader", ...listings.slice(0, 1).map((l) => `/en/bostader/${l.slug}`), "/en/sparade", "/en/adam", "/en/kalkyler", "/en/kalkyler#rad", "/en/sa-gar-det-till", "/en/omraden", "/en/omraden/taby", "/en/fraga", "/en/finns-inte"].map((path) => ({ path, look: "dark", member: false })),
  // The whole presentations, as a client with a key sees them.
  ...listings.map((l, i) => ({ path: `/bostader/${l.slug}`, look: i % 2 ? "light" : "dark", member: true })),
  ...listings.slice(1, 2).map((l) => ({ path: `/en/bostader/${l.slug}`, look: "light", member: true })),
  { path: "/fraga", look: "dark", member: true },
];
