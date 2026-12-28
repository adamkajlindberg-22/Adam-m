import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import type { Metadata } from "next";
import { getPortal } from "@/lib/data";
import { AgentPage } from "@/views/AgentPage";
import { pageParts } from "./common";

export function agentPage(locale: Locale) {
  const { say } = pageParts(locale);
  return { metadata: { title: say.agent } satisfies Metadata, Page: async () => <AgentPage portal={cardsOf(await getPortal(locale))} /> };
}
