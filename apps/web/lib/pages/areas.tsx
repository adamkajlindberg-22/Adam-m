import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import { AREA_FACTS } from "@ljuset/domain/areas";
import type { Metadata } from "next";
import { AREA_IDS } from "@/lib/areas";
import { getPortal } from "@/lib/data";
import { AreasView, type AreaFigures } from "@/views/AreasView";
import { pageParts } from "./common";

export function areasPage(locale: Locale) {
  const { know } = pageParts(locale);
  return {
    metadata: { title: know.areas.title, description: know.areas.text } satisfies Metadata,
    Page: async () => <AreasView portal={cardsOf(await getPortal(locale))} figures={Object.fromEntries(AREA_IDS.map((id) => [id, AREA_FACTS[id].metrics])) as AreaFigures} />,
  };
}
