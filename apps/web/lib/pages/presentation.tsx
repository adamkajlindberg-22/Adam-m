import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import { nearHome } from "@ljuset/domain/areas";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Me } from "@/client/me";
import { PresentationView } from "@/client/selling/PresentationView";
import { getPortalForMe } from "@/lib/data";
import { pageParts } from "./common";

export function presentationPage(locale: Locale) {
  const { selling, routes, onlyMine } = pageParts(locale);
  return {
    metadata: { title: selling.presentation.title } satisfies Metadata,
    Page: async () => {
      const circle = await onlyMine();
      if (!circle.intakes.length) redirect(routes.room);
      return (
        <Me initial={circle}>
          <PresentationView portal={cardsOf(await getPortalForMe(locale))} near={Object.fromEntries(circle.intakes.flatMap((i) => (i.position ? [[i.id, nearHome(i.position)]] : [])))} now={new Date().toISOString()} />
        </Me>
      );
    },
  };
}
