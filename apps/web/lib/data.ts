import "server-only";
import { cache } from "react";
import { revalidatePath } from "next/cache";
import type { Portal } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { readPortal, readPortalAs, seal, type Session } from "@ljuset/server";
import { database } from "./server";
import { currentSession, portalSecret } from "./session";

const kept = globalThis as typeof globalThis & { lastPages?: Map<string, Portal> };
const last = (kept.lastPages ??= new Map());
const LINK_HOURS = 1;

/** Our own copies open by the document's name. Someone signed in gets a link of their own that soon runs out. */
function withLinks(portal: Portal, session?: Session): Portal {
  const until = Date.now() + LINK_HOURS * 3_600_000;
  return {
    ...portal,
    homes: portal.homes.map((h) => ({ ...h, documents: h.documents.map((d) => (d.own ? { ...d, url: `/dokument/${d.id}${session ? `/${seal(portalSecret()!, `${d.id}/${session.personId}`, until)}` : ""}` } : d)) })),
  };
}

/** The short pages, for anyone. If the database does not answer, the last good ones stay up. */
export const getPortal = cache(async (locale: Locale): Promise<Portal> => {
  const db = database();
  if (!db) return { homes: [] };
  try {
    const portal = withLinks(await db.as("anon", (q) => readPortal(q, locale)));
    last.set(locale, portal);
    return portal;
  } catch (error) {
    const before = last.get(locale);
    if (!before) throw error;
    console.error("the database does not answer", error);
    return before;
  }
});
/** The pages as whoever is asking may see them. */
export const getPortalForMe = cache(async (locale: Locale): Promise<Portal> => {
  const session = await currentSession().catch(() => undefined);
  if (!session) return getPortal(locale);
  return withLinks(await database()!.as("portal_person", (q) => readPortalAs(q, locale), session.personId), session);
});

/** Every page and what the app reads are built anew at the next visit. */
export function refreshPages() {
  revalidatePath("/", "layout");
  revalidatePath("/en", "layout");
  revalidatePath("/api/portal/[locale]", "page");
  revalidatePath("/api/portal/sv");
  revalidatePath("/api/portal/en");
}
