import "server-only";
import { texts, type Locale } from "@ljuset/i18n";
import { clientTexts } from "@ljuset/i18n/client";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { sellingTexts } from "@ljuset/i18n/selling";
import { openOwn, worksHere } from "@ljuset/server";
import { notFound, redirect } from "next/navigation";
import { getPortalForMe } from "@/lib/data";
import { routesFor } from "@/lib/routes";
import { database } from "@/lib/server";
import { currentSession, hasAccounts } from "@/lib/session";

export interface AreaProps {
  params: Promise<{ area: string }>;
}
export interface SlugProps {
  params: Promise<{ slug: string }>;
}

/**
 * Every page in one language. Swedish and English have route folders of their own, `app/(sv)` and `app/en`,
 * that hold nothing but these. A shared `[locale]` folder behind a rewrite confuses the router of Next,
 * which reads the first word of a Swedish address as a language and then asks for it without end.
 *
 * Every page also has a module of its own. A page that shares one with the others makes its visitors fetch them all.
 */
export function pageParts(locale: Locale) {
  const { say } = texts(locale);
  const words = clientTexts(locale);
  const selling = sellingTexts(locale);
  const routes = routesFor(locale);
  const know = knowledgeTexts(locale);
  const today = () => new Date().toISOString().slice(0, 10);
  /** Whoever is signed in as a client, with everything the portal has about them. */
  const mine = async () => {
    const session = await currentSession().catch(() => undefined);
    return session && !worksHere(session) ? openOwn(database()!, session.personId) : undefined;
  };
  const onlyMine = async () => {
    if (!hasAccounts()) notFound();
    const session = await currentSession();
    if (!session) redirect(routes.signIn);
    if (worksHere(session)) redirect(routes.studio);
    return (await mine())!;
  };
  const findHome = async (params: SlugProps["params"]) => {
    const { slug } = await params;
    const { homes } = await getPortalForMe(locale);
    const i = homes.findIndex((h) => h.slug === slug);
    return { home: homes[i], next: homes.length > 1 ? homes[(i + 1) % homes.length] : undefined };
  };

  return { say, words, selling, routes, know, today, mine, onlyMine, findHome };
}
