import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import type { Metadata } from "next";
import { getPortalForMe } from "@/lib/data";
import { AskView } from "@/views/ask/AskView";
import { pageParts } from "./common";

export function askPage(locale: Locale) {
  const { say } = pageParts(locale);
  return { metadata: { title: say.nav.ask } satisfies Metadata, Page: async () => <AskView portal={cardsOf(await getPortalForMe(locale))} /> };
}
