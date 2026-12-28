import "server-only";
import type { Locale } from "@ljuset/i18n";
import { studioTexts } from "@ljuset/i18n/studio";
import { factorsOf, worksHere } from "@ljuset/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { database } from "@/lib/server";
import { currentSession, staffSession, studioExists } from "@/lib/session";
import { StudioGate } from "@/studio/Gate";

export function studioPage(locale: Locale) {
  return {
    metadata: { title: studioTexts(locale).title } satisfies Metadata,
    Page: async () => {
      if (!studioExists()) notFound();
      const session = await currentSession();
      const inside = !!(await staffSession());
      const factors = session && worksHere(session) && !inside ? await factorsOf(database()!, session.personId) : undefined;
      return (
        <>
          {/* A hint from React waits for the scripts. A link in the page does not, and the library is the largest thing the Studio fetches. */}
          {inside && ["/api/studio", "/api/studio/circle"].map((path) => <link key={path} rel="preload" as="fetch" href={path} crossOrigin="anonymous" />)}
          <StudioGate start={inside ? "inside" : factors ? (factors.phone || factors.passkeys.length ? "second" : "set-up") : "key"} have={factors && { phone: factors.phone, passkey: factors.passkeys.length > 0 }} me={session?.personId} />
        </>
      );
    },
  };
}
