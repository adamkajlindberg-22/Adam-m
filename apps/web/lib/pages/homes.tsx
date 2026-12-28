import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import type { Metadata } from "next";
import { getPortalForMe } from "@/lib/data";
import { HomesView } from "@/views/HomesView";
import { pageParts } from "./common";

export function homesPage(locale: Locale) {
  const { say } = pageParts(locale);
  return { metadata: { title: say.homes.title } satisfies Metadata, Page: async () => <HomesView portal={cardsOf(await getPortalForMe(locale))} /> };
}
