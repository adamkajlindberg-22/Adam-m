import "server-only";
import type { Locale } from "@ljuset/i18n";
import { entriesOf, guideOf } from "@ljuset/domain/knowledge";
import type { Metadata } from "next";
import { getPortal } from "@/lib/data";
import { GuideView } from "@/views/GuideView";
import { pageParts } from "./common";

export function guidePage(locale: Locale) {
  const { know } = pageParts(locale);
  return {
    metadata: { title: know.guide.title, description: know.guide.text } satisfies Metadata,
    Page: async () => {
      const { agent, syncedAt, guide } = await getPortal(locale);
      return <GuideView guide={guideOf(entriesOf(guide))} agent={agent} syncedAt={syncedAt} />;
    },
  };
}
