import "server-only";
import type { Locale } from "@ljuset/i18n";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Me } from "@/client/me";
import { SaleView } from "@/client/selling/SaleView";
import { getPortalForMe } from "@/lib/data";
import { pageParts } from "./common";

export function salePage(locale: Locale) {
  const { selling, routes, onlyMine } = pageParts(locale);
  return {
    metadata: { title: selling.sale.title } satisfies Metadata,
    Page: async () => {
      const circle = await onlyMine();
      const { homes, agent, syncedAt } = await getPortalForMe(locale);
      const mine = homes.filter((h) => circle.people[0]!.homes.some((x) => x.id === h.id && x.as === "seller"));
      if (!mine.length) redirect(routes.room);
      return (
        <Me initial={circle}>
          <SaleView homes={mine} agent={agent} syncedAt={syncedAt} now={new Date().toISOString()} />
        </Me>
      );
    },
  };
}
