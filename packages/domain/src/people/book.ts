import { AREA_KEYS } from "../areas/near";
import { fail, filled, flag, id, list, number, object, oneOf, readDay, readFile, text, type Reader } from "../library/read";
import { dayOf } from "./person";
import { RECEIPT_KINDS, type Book, type BookEvent, type Circle, type Receipt, type Reminder } from "./types";

/** Everything someone can do in their own book of value. */
export type BookCommand =
  | { do: "book"; book: Omit<Book, "personId" | "createdAt" | "sharedAt"> }
  | { do: "drop-book"; id: string }
  | { do: "share-book"; id: string; yes: boolean }
  | { do: "event"; event: BookEvent }
  | { do: "drop-event"; id: string }
  | { do: "receipt"; receipt: Receipt }
  | { do: "drop-receipt"; id: string }
  | { do: "reminder"; reminder: Omit<Reminder, "toldAt"> }
  /** Done: it comes back later, or goes for good. */
  | { do: "reminder-done"; id: string }
  | { do: "drop-reminder"; id: string };
export const MOST_BOOKS = 5;

const put = <T extends { id: string }>(all: T[], one: T): T[] => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one]);
const drop = <T extends { id: string }>(all: T[], one: string): T[] => (all.some((x) => x.id === one) ? all.filter((x) => x.id !== one) : fail("id"));

/** The next time something that comes back is due, counted from the day it was due and always ahead of today. */
export function nextTime(on: string, every: number, today: string): string {
  const [y, m, d] = on.slice(0, 10).split("-").map(Number) as [number, number, number];
  for (let n = 1; ; n++) {
    const month = m - 1 + every * n;
    // The thirty-first becomes the last day of a shorter month.
    const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
    const next = new Date(Date.UTC(y, month, Math.min(d, last))).toISOString().slice(0, 10);
    if (next > today) return next;
  }
}

export function applyBook(circle: Circle, me: string, command: BookCommand, now: string): Circle {
  const mine = (bookId: string) => circle.books.some((b) => b.id === bookId && b.personId === me) || fail("bookId");
  /** What is already there may not be moved to another book, or be taken from someone else's. */
  const same = <T extends { id: string; bookId: string }>(all: T[], one: T) => {
    mine(one.bookId);
    const old = all.find((x) => x.id === one.id);
    if (old && old.bookId !== one.bookId) fail("bookId");
    return put(all, one);
  };
  const own = <T extends { id: string; bookId: string }>(all: T[], one: string) => {
    mine((all.find((x) => x.id === one) ?? fail("id")).bookId);
    return drop(all, one);
  };
  switch (command.do) {
    case "book": {
      const old = circle.books.find((b) => b.id === command.book.id);
      if (old ? old.personId !== me : circle.books.filter((b) => b.personId === me).length >= MOST_BOOKS) fail("book");
      return { ...circle, books: put(circle.books, { ...command.book, personId: me, createdAt: old?.createdAt ?? now, ...(old?.sharedAt ? { sharedAt: old.sharedAt } : {}) }) };
    }
    case "drop-book": {
      mine(command.id);
      const not = <T extends { bookId: string }>(all: T[]) => all.filter((x) => x.bookId !== command.id);
      return { ...circle, books: drop(circle.books, command.id), bookEvents: not(circle.bookEvents), receipts: not(circle.receipts), reminders: not(circle.reminders) };
    }
    case "share-book": {
      mine(command.id);
      const { sharedAt, ...book } = circle.books.find((b) => b.id === command.id)!;
      return { ...circle, books: put(circle.books, command.yes ? { ...book, sharedAt: sharedAt ?? now } : book) };
    }
    case "event":
      return { ...circle, bookEvents: same(circle.bookEvents, command.event) };
    case "drop-event":
      return { ...circle, bookEvents: own(circle.bookEvents, command.id), receipts: circle.receipts.map(({ eventId, ...r }) => (eventId && eventId !== command.id ? { ...r, eventId } : r)) };
    case "receipt":
      if (command.receipt.eventId && !circle.bookEvents.some((e) => e.id === command.receipt.eventId && e.bookId === command.receipt.bookId)) fail("receipt.eventId");
      return { ...circle, receipts: same(circle.receipts, command.receipt) };
    case "drop-receipt":
      return { ...circle, receipts: own(circle.receipts, command.id) };
    case "reminder":
      return { ...circle, reminders: same(circle.reminders, command.reminder) };
    case "reminder-done": {
      const old = circle.reminders.find((r) => r.id === command.id) ?? fail("id");
      mine(old.bookId);
      const { toldAt: _t, ...r } = old;
      return { ...circle, reminders: r.every ? put(circle.reminders, { ...r, on: nextTime(r.on, r.every, dayOf(now)) }) : drop(circle.reminders, r.id) };
    }
    case "drop-reminder":
      return { ...circle, reminders: own(circle.reminders, command.id) };
  }
}

/* ---- What the receipts are worth in the tax return ---- */

/** Repairs count for the year of the sale and this many years before it. */
export const REPAIR_YEARS = 5;
export interface ReceiptYear {
  year: number;
  /** New building work, and repairs that are not too old. */
  counted: number;
  /** Repairs from too long ago, and what never counts. */
  outside: number;
  /** The year reaches the least that counts. */
  enough: boolean;
}
/** Which costs may be deducted if the home were sold in `sale`. Each year must reach the least amount by itself. */
export function improvementsOf(receipts: Pick<Receipt, "amount" | "on" | "kind">[], sale: number, least: number): { years: ReceiptYear[]; total: number } {
  const years = new Map<number, ReceiptYear>();
  for (const r of receipts) {
    const year = Number(r.on.slice(0, 4));
    const counts = r.kind === "new" || (r.kind === "repair" && year >= sale - REPAIR_YEARS);
    const old = years.get(year) ?? { year, counted: 0, outside: 0, enough: false };
    const counted = old.counted + (counts ? r.amount : 0);
    years.set(year, { year, counted, outside: old.outside + (counts ? 0 : r.amount), enough: counted >= least });
  }
  const all = [...years.values()].sort((a, b) => b.year - a.year);
  return { years: all, total: all.reduce((n, y) => n + (y.enough ? y.counted : 0), 0) };
}

const label = text(300);
const picture = object({ file: readFile, width: number(1, 1e5), height: number(1, 1e5) }, ["file", "width", "height"]);
const kronor = number(0, 1e9);
export const BOOK_COMMANDS: { [K in BookCommand["do"]]: Reader<unknown> } = {
  book: object({ do: label, book: object({ id, address: filled(160), area: oneOf(...AREA_KEYS), rooms: number(1, 30), livingArea: number(1, 2000), builtYear: number(1500, 2100), money: object({ bought: kronor, boughtOn: readDay, contributions: kronor, loan: kronor }, []) }, ["id", "address"]) }, ["book"]),
  "drop-book": object({ do: label, id }, ["id"]),
  "share-book": object({ do: label, id, yes: flag }, ["id", "yes"]),
  event: object({ do: label, event: object({ id, bookId: id, what: filled(200), on: readDay, by: text(200), note: text(4000), pictures: list(picture, 20) }, ["id", "bookId", "what", "on", "pictures"]) }, ["event"]),
  "drop-event": object({ do: label, id }, ["id"]),
  receipt: object({ do: label, receipt: object({ id, bookId: id, eventId: id, what: filled(200), amount: number(0.01, 1e9), on: readDay, kind: oneOf(...RECEIPT_KINDS), file: object({ file: readFile, type: oneOf("image/webp", "application/pdf"), width: number(1, 1e5), height: number(1, 1e5) }, ["file", "type"]) }, ["id", "bookId", "what", "amount", "on", "kind"]) }, ["receipt"]),
  "drop-receipt": object({ do: label, id }, ["id"]),
  reminder: object({ do: label, reminder: object({ id, bookId: id, what: filled(200), on: readDay, every: number(1, 240) }, ["id", "bookId", "what", "on"]) }, ["reminder"]),
  "reminder-done": object({ do: label, id }, ["id"]),
  "drop-reminder": object({ do: label, id }, ["id"]),
};
