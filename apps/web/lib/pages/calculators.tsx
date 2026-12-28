import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf, lendingRulesOn, saleRulesOn } from "@ljuset/domain";
import type { Metadata } from "next";
import { getPortalForMe } from "@/lib/data";
import { CalculatorsView } from "@/views/CalculatorsView";
import { pageParts } from "./common";

export function calculatorsPage(locale: Locale) {
  const { know, today } = pageParts(locale);
  return {
    metadata: { title: know.buy.title, description: know.buy.text } satisfies Metadata,
    Page: async () => {
      const portal = await getPortalForMe(locale);
      return <CalculatorsView portal={cardsOf(portal)} lending={lendingRulesOn(today(), portal.guide?.rates)} sale={saleRulesOn(today(), portal.guide?.rates)} />;
    },
  };
}
