import "server-only";
import { cache } from "react";
import { revalidatePath } from "next/cache";
import type { Portal } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { readPortal } from "@ljuset/server";
import { database } from "./server";

/** Reads the finished pages as a visitor. If the database does not answer, the last good page stays up. */
export const getPortal = cache(async (locale: Locale): Promise<Portal> => (await database()?.as("anon", (q) => readPortal(q, locale))) ?? { homes: [] });

/** Every page and what the app reads are built anew at the next visit. */
export function refreshPages() {
  revalidatePath("/", "layout");
  revalidatePath("/en", "layout");
  revalidatePath("/api/portal/[locale]", "page");
  revalidatePath("/api/portal/sv");
  revalidatePath("/api/portal/en");
}
