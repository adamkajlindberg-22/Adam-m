import type { Letter, Why } from "@ljuset/domain";
import { texts, type Locale } from "@ljuset/i18n";
import { mandateTexts } from "@ljuset/i18n/mandates";
import { peopleTexts } from "@ljuset/i18n/people";

/** The day in words, whatever clock the reader has. */
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** Why someone should hear from Adam, as the end of a sentence that begins with their name. */
export function whyWords(why: Why, locale: Locale, address: (id: string) => string): string {
  const { letter: w } = mandateTexts(locale);
  const { format } = texts(locale);
  switch (why.kind) {
    case "next":
      return w.why.next(why.what);
    case "follow-up":
      return [w.why.followUp(address(why.listingId), format.dayOfYear(noon(why.day))), why.interest && w.why.interest[why.interest]].filter(Boolean).join(", ");
    case "key":
      return w.why.key(why.days);
    case "opened":
      return w.why.opened(why.intake.address);
    case "quiet":
      return w.why.quiet(address(why.listingId), why.days);
    case "answer":
      return w.why.answer[why.about][why.says];
  }
}
export const isQuietDay = (l: Letter) => !l.viewings.length && !l.meetings.length && !l.applications.length && !l.questions.length && !l.contact.length;

/** The morning letter in plain letters, the way it goes out by e-mail. */
export function letterText(l: Letter, locale: Locale, address: (id: string) => string): string {
  const { letter: w } = mandateTexts(locale);
  const { format } = texts(locale);
  const { desk } = peopleTexts(locale);
  const at = (iso: string) => format.time(new Date(iso));
  const part = (title: string, lines: string[]) => (lines.length ? [`${title}\n${lines.map((x) => `- ${x}`).join("\n")}`] : []);
  return [
    w.greeting(format.day(noon(l.day))),
    ...(isQuietDay(l) ? [w.empty] : []),
    ...part(w.viewings, l.viewings.map((v) => `${w.viewing(at(v.start), address(v.listingId))}, ${w.signed(v.signed)}`)),
    ...part(w.meetings, l.meetings.map((m) => w.meeting(at(m.intake.meeting!), m.person.name, m.intake.address))),
    ...part(w.applications, l.applications.map((a) => `${a.name}. ${desk.application[a.kind]}`)),
    ...part(w.questions, l.questions.map((q) => `${q.person.name}: ${q.question.text}`)),
    ...part(w.contact, l.contact.map((c) => `${c.person.name}: ${c.why.map((x) => whyWords(x, locale, address)).join(". ")}`)),
    w.footer,
  ].join("\n\n");
}
