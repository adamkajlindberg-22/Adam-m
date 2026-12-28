import { NOTICES, type Notices, type Person, type Role } from "./types";

let days: Intl.DateTimeFormat | undefined;
/** The day in Stockholm, as 2026-12-28. */
export const dayOf = (iso: string) => (days ??= new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" })).format(new Date(iso));

export type Contact = Pick<Person, "name" | "email" | "phone" | "language">;
/** Whether someone is a real client. Whoever works here, or tries the app for a store, is never part of a number that is shown to anyone. */
export const isCounted = (p: Pick<Person, "roles" | "trial">) => !p.trial && !p.roles.some((r) => r === "owner" || r === "assistant");
export const NO_NOTICES: Notices = { room: [], answer: [], viewing: [], preview: [], match: [], sale: [], reminder: [] };
/** Whoever left an e-mail address or a number asked to be reached there about the homes. Marketing is something else. */
export const usual = ({ email, phone }: Pick<Person, "email" | "phone">): Notices[keyof Notices] => (email ? ["email"] : phone ? ["sms"] : []);
/** What someone has chosen. A kind of notice that came later than their choice starts as usual. */
export const noticesOf = (p: Pick<Person, "email" | "phone"> & { notices?: Partial<Notices> }): Notices => Object.fromEntries(NOTICES.map((n) => [n, p.notices?.[n] ?? (n === "sale" || n === "reminder" ? usual(p) : [])])) as Notices;

export function newPerson(personId: string, contact: Contact, role: Exclude<Role, "owner">, now: string): Person {
  const by = usual(contact);
  return { id: personId, ...contact, state: "active", roles: [role], homes: [], notices: Object.fromEntries(NOTICES.map((n) => [n, n === "preview" && role !== "member" ? [] : [...by]])) as Notices, createdAt: now };
}
