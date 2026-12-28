import "server-only";
import type { Locale } from "@ljuset/i18n";
import { peekKey, worksHere } from "@ljuset/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KeyView, type KeyPage } from "@/client/KeyView";
import { getPortal } from "@/lib/data";
import { database } from "@/lib/server";
import { currentSession, hasAccounts } from "@/lib/session";
import { pageParts } from "./common";

export function keyPage(locale: Locale) {
  const { words } = pageParts(locale);
  return {
    metadata: { title: words.key.open, referrer: "no-referrer" } satisfies Metadata,
    /** Looking at a key uses nothing up, so a mail program that opens links on its own does no harm. */
    Page: async ({ params }: { params: Promise<{ code: string }> }) => {
      const { code } = await params;
      if (!hasAccounts()) notFound();
      const session = await currentSession();
      // Adam trying his own sign is not a guest at his own viewing.
      const peek = await peekKey(database()!, code, session && !worksHere(session) ? session.personId : undefined);
      const { homes } = await getPortal(locale);
      const home = homes.find((h) => h.id === peek.listingId);
      const seen = home ?? homes[0];
      const page: KeyPage = {
        code,
        door: peek.door,
        kind: peek.kind,
        name: peek.name,
        greeting: peek.greeting,
        ...(peek.opens ? { opens: peek.opens } : {}),
        ...(seen ? { behind: { picture: seen.hero, focus: seen.heroFocus } } : {}),
        ...(home ? { home: { slug: home.slug, address: home.address } } : {}),
      };
      return <KeyView key={code} page={page} />;
    },
  };
}
