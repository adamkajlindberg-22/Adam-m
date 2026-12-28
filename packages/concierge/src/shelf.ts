import type { Portal } from "@ljuset/domain";
import { entriesOf } from "@ljuset/domain/knowledge";
import type { Locale } from "@ljuset/i18n";
import type { Shelf } from "./types";

/** What one person may be answered from: the pages as they see them, and the text of the documents they may open. */
export function shelfFor(o: { portal: Portal; locale: Locale; here?: string; today: string; pages: Shelf["pagesOf"] }): Shelf {
  const { portal } = o;
  return {
    locale: o.locale,
    today: o.today,
    homes: portal.homes,
    ...(portal.syncedAt ? { readAt: portal.syncedAt } : {}),
    ...(o.here && portal.homes.some((h) => h.id === o.here) ? { here: o.here } : {}),
    ...(portal.agent ? { agent: { name: portal.agent.name, phone: portal.agent.phone, email: portal.agent.email } } : {}),
    entries: entriesOf(portal.guide),
    rates: portal.guide?.rates ?? [],
    areaWords: portal.guide?.areas ?? {},
    pagesOf: o.pages,
  };
}
