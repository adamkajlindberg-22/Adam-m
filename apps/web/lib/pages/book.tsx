import "server-only";
import type { Locale } from "@ljuset/i18n";
import { saleRulesOn } from "@ljuset/domain";
import type { Metadata } from "next";
import { Me } from "@/client/me";
import { BookView } from "@/client/selling/BookView";
import { getPortal } from "@/lib/data";
import { pageParts } from "./common";

export function bookPage(locale: Locale) {
  const { selling, today, onlyMine } = pageParts(locale);
  return {
    metadata: { title: selling.book.title, description: selling.book.lead } satisfies Metadata,
    Page: async () => {
      const circle = await onlyMine();
      const { agent, syncedAt, guide } = await getPortal(locale);
      return (
        <Me initial={circle}>
          <BookView agent={agent} syncedAt={syncedAt} rules={saleRulesOn(today(), guide?.rates)} />
        </Me>
      );
    },
  };
}
