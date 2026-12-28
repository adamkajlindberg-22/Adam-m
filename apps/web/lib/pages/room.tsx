import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import type { Metadata } from "next";
import { RoomView } from "@/client/RoomView";
import { Me } from "@/client/me";
import { getPortalForMe } from "@/lib/data";
import { pageParts } from "./common";

export function roomPage(locale: Locale) {
  const { say, onlyMine } = pageParts(locale);
  return {
    metadata: { title: say.nav.room } satisfies Metadata,
    Page: async () => {
      const circle = await onlyMine();
      return (
        <Me initial={circle}>
          <RoomView portal={cardsOf(await getPortalForMe(locale))} now={new Date().toISOString()} />
        </Me>
      );
    },
  };
}
