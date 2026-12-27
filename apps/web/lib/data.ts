import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cache } from "react";
import { ENTRANCE, LISTING_OVERRIDES } from "@ljuset/domain/overrides";
import { buildPortal } from "@ljuset/domain";

const PRIVATE = join(process.cwd(), "../../packages/domain/src/fixtures/private");
const read = (name: string) => {
  const file = join(PRIVATE, name);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
};

/** Reads what the import stored. Without an import there are no homes, and never made-up ones. */
export const getPortal = cache(() => buildPortal(read("store.json"), read("media.json") ?? {}, LISTING_OVERRIDES, ENTRANCE));
