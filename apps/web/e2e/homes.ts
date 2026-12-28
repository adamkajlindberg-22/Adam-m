import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { buildPortal, type Entrance, type Home, type Library } from "@ljuset/domain";

const root = join(import.meta.dirname, "../../..");
const read = <T,>(file: string): T | undefined => (existsSync(join(root, file)) ? JSON.parse(readFileSync(join(root, file), "utf8")) : undefined);
const library = read<Library>(".data/library.json");
const entrance = read<Entrance>("packages/domain/src/listings/overrides/entrance.json")!;
/** The tests run against whatever the portal knows, so they hold no listing data themselves. */
export const listings: Home[] = library ? buildPortal(library, entrance).homes : [];
export const needsListings = () => test.skip(!listings.length, "Run `pnpm portal dump .data/library.json` first.");
const swedish = ["/", "/bostader", ...listings.map((l) => `/bostader/${l.slug}`), "/sparade", "/adam", "/finns-inte"];
/** Every Swedish page in one light, and the pages with a layout of their own in the other light and language. */
export const visits = [
  ...swedish.map((path) => ({ path, look: "light" })),
  ...["/en", "/en/bostader", ...listings.slice(0, 1).map((l) => `/en/bostader/${l.slug}`), "/en/sparade", "/en/adam", "/en/finns-inte"].map((path) => ({ path, look: "dark" })),
];
