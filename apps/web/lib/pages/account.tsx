import "server-only";
import type { Locale } from "@ljuset/i18n";
import type { Metadata } from "next";
import { AccountView } from "@/client/AccountView";
import { Me } from "@/client/me";
import { getPortal } from "@/lib/data";
import { pageParts } from "./common";

export function accountPage(locale: Locale) {
  const { words, onlyMine } = pageParts(locale);
  return {
    metadata: { title: words.account.title } satisfies Metadata,
    Page: async () => {
      const circle = await onlyMine();
      const { agent, syncedAt } = await getPortal(locale);
      return (
        <Me initial={circle}>
          <AccountView agent={agent} syncedAt={syncedAt} />
        </Me>
      );
    },
  };
}
