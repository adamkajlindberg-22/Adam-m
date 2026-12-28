import "server-only";
import type { Locale } from "@ljuset/i18n";
import { peekKey, worksHere } from "@ljuset/server";
import type { KeyPage } from "@/client/KeyView";
import { getPortal } from "./data";
import { database } from "./server";
import { currentSession } from "./session";

/** What stands on the door. Looking at a key uses nothing up, so a mail program that opens links on its own does no harm. */
export async function lookAtKey(code: string, locale: Locale): Promise<KeyPage> {
  const session = await currentSession();
  // Adam trying his own sign is not a guest at his own viewing.
  const peek = await peekKey(database()!, code, session && !worksHere(session) ? session.personId : undefined);
  const { homes } = await getPortal(locale);
  const home = homes.find((h) => h.id === peek.listingId);
  const seen = home ?? homes[0];
  return {
    code,
    door: peek.door,
    kind: peek.kind,
    name: peek.name,
    greeting: peek.greeting,
    ...(peek.opens ? { opens: peek.opens } : {}),
    ...(seen ? { behind: { picture: seen.hero, focus: seen.heroFocus } } : {}),
    ...(home ? { home: { slug: home.slug, address: home.address } } : {}),
  };
}
