import "server-only";
import type { Locale } from "@ljuset/i18n";
import { cardsOf } from "@ljuset/domain";
import { getPortal } from "@/lib/data";
import { EntranceView } from "@/views/EntranceView";

export function startPage(locale: Locale) {
  return { Page: async () => <EntranceView portal={cardsOf(await getPortal(locale))} /> };
}
