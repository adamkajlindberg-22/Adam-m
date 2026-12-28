import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import type { Store } from "@ljuset/domain";

const file = join(import.meta.dirname, "../../../packages/domain/src/fixtures/private/store.json");
/** The tests run against whatever the import has stored, so they hold no listing data themselves. */
export const store: Store | undefined = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
export const listings = store ? store.listings.map((s) => s.listing) : [];
export const needsListings = () => test.skip(!listings.length, "Run `pnpm import:listings` first.");
const swedish = ["/", "/bostader", ...listings.map((l) => `/bostader/${l.slug}`), "/sparade", "/adam", "/finns-inte"];
/** Every Swedish page in one light, and the pages with a layout of their own in the other light and language. */
export const visits = [
  ...swedish.map((path) => ({ path, look: "light" })),
  ...["/en", "/en/bostader", ...listings.slice(0, 1).map((l) => `/en/bostader/${l.slug}`), "/en/sparade", "/en/adam", "/en/finns-inte"].map((path) => ({ path, look: "dark" })),
];
