import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf, lendingRulesOn } from "@ljuset/domain";
import { knownPlaces } from "@ljuset/domain/areas";
import type { Metadata } from "next";
import { getPortalForMe } from "@/lib/data";
import { SavedView } from "@/views/SavedView";
import { pageParts } from "./common";

export function savedPage(locale: Locale) {
  const { know, today } = pageParts(locale);
  return {
    metadata: { title: know.compare.title } satisfies Metadata,
    Page: async () => {
      const portal = await getPortalForMe(locale);
      return <SavedView portal={cardsOf(portal)} rules={lendingRulesOn(today(), portal.guide?.rates)} known={knownPlaces()} />;
    },
  };
}
