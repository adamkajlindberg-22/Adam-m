import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import { AREA_FACTS, COUNTRY, isCompulsory, PLACE_SOURCE, SCHOOL_SOURCE } from "@ljuset/domain/areas";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AREAS, type AreaId } from "@/lib/areas";
import { getPortal } from "@/lib/data";
import { AreaView } from "@/views/AreaView";
import { pageParts, type AreaProps } from "./common";

export function areaPage(locale: Locale) {
  const { say } = pageParts(locale);
  return {
    generateMetadata: async ({ params }: AreaProps): Promise<Metadata> => {
      const { area } = await params;
      return area in AREAS ? { title: say.agentPage.areaNames[area as AreaId] } : {};
    },
    Page: async ({ params }: AreaProps) => {
      const { area } = await params;
      if (!Object.hasOwn(AREAS, area)) notFound();
      const id = area as AreaId;
      const portal = await getPortal(locale);
      const facts = AREA_FACTS[id];
      return <AreaView portal={cardsOf(portal)} page={{ id, facts: { ...facts, schools: facts.schools.filter(isCompulsory) }, country: COUNTRY, schoolSource: SCHOOL_SOURCE, placeSource: PLACE_SOURCE, words: portal.guide?.areas[id]?.[locale] }} />;
    },
  };
}
