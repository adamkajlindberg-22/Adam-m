import "server-only";
import { join } from "node:path";
import { connect, DATA_DIR, diskFiles, useFonts, type Db } from "@ljuset/server";

const kept = globalThis as typeof globalThis & { portalDb?: Db };

/** Undefined where no database is set up: the pages are then empty, and never made up. */
export const database = (): Db | undefined => (process.env.DATABASE_URL ? (kept.portalDb ??= connect(process.env.DATABASE_URL)) : undefined);
export const files = diskFiles(DATA_DIR);
/** The portal's own letters, for what the server writes on pictures. */
export const letters = () => useFonts(join(process.cwd(), "public/fonts"));
