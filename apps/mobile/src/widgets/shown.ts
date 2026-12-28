import { zonedParts } from "@ljuset/domain";
import type { Format } from "@ljuset/i18n";
import type { AppWords } from "@ljuset/i18n/app";
import type { nextViewing } from "../pocket";

export interface Shown extends Record<string, string> {
  when: string;
  title: string;
  time: string;
  url: string;
}
type Next = ReturnType<typeof nextViewing>;
/** What stands on the home screen, and from when there is nothing there any more. Which home it is stands there only because the client put the widget there. */
export function shownFor(next: Next, a: AppWords, format: Format): { now: Shown; after: { at: Date; shown: Shown }[] } {
  const none: Shown = { when: a.viewing.title, title: a.widget.none, time: "", url: "ljusethemma:///visning" };
  if (!next) return { now: none, after: [] };
  const [start, end] = [new Date(next.start), next.end ? new Date(next.end) : undefined];
  const day = format.day(start);
  const over = end ?? new Date(start.getTime() + 60 * 60_000);
  return { now: { when: a.viewing.next, title: next.home.address, time: `${day.charAt(0).toUpperCase()}${day.slice(1)} ${format.time(start)}${end ? `–${format.time(end)}` : ""}`, url: "ljusethemma:///visning" }, after: [{ at: over, shown: none }] };
}
/** Whether two instants are on the same day in Stockholm. */
export const sameDay = (a: Date, b: Date) => {
  const [x, y] = [zonedParts(a), zonedParts(b)];
  return x.year === y.year && x.month === y.month && x.day === y.day;
};
