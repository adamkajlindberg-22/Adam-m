import "server-only";
import type { Locale } from "@ljuset/i18n";
import { privacyTexts } from "@ljuset/i18n/privacy";
import type { Metadata } from "next";
import { getPortal } from "@/lib/data";
import { PrivacyView } from "@/views/PrivacyView";

export function privacyPage(locale: Locale) {
  return {
    metadata: { title: privacyTexts(locale).title } satisfies Metadata,
    async Page() {
      const { agent, syncedAt } = await getPortal(locale);
      return <PrivacyView agent={agent} syncedAt={syncedAt} />;
    },
  };
}
