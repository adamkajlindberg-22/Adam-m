import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import type { Store } from "@ljuset/domain";

const file = join(import.meta.dirname, "../../../packages/domain/src/fixtures/private/store.json");
/** The tests run against whatever the import has stored, so they hold no listing data themselves. */
export const store: Store | undefined = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
export const listings = store ? Object.values(store.listings).map((s) => s.listing) : [];
export const needsListings = () => test.skip(!listings.length, "Run `pnpm import:listings` first.");
export const paths = ["/", "/bostader", ...listings.map((l) => `/bostader/${l.slug}`), "/sparade", "/adam", "/finns-inte"];
