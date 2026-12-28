import { applyClient } from "../people/client";
import { hashCode } from "../people/code";
import { NO_NOTICES } from "../people/person";
import { textToAsk } from "../people/sale";
import { applyStaff, type StaffCommand } from "../people/staff";
import { emptyCircle, type Circle, type Person } from "../people/types";
import type { Home, Picture } from "../portal/model";

/** The one whose key is there to try: a client who looks for a home and sells one. */
export const DEMO_CLIENT = "kim";
const ADAM = "adam";
const now = () => new Date().toISOString();
const inDays = (days: number, hour = 12) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};
/** The first few pictures of a home, for the seller to say yes to. */
export const picturesToAsk = (h: Home): Picture[] => [h.hero, ...h.walk.flatMap((r) => r.pictures)].filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i).slice(0, 5);

/** A small circle where everything there is to see has something in it. Nobody in it exists. Only for versions to try. */
export async function demoCircle(homes: Home[], codes: { key: string; viewing: string }): Promise<Circle> {
  const [first, second, third] = [homes[0]!, homes[1] ?? homes[0]!, homes[2] ?? homes[0]!];
  const adam: Person = { id: ADAM, name: "Adam Lindberg", language: "sv", state: "active", roles: ["owner"], homes: [], notices: NO_NOTICES, createdAt: now() };
  const contact = { name: "Kim Exempel", email: "kim@example.com", language: "sv" } as const;
  const key = { id: "nyckel", hash: await hashCode(codes.key), expiresAt: inDays(300) };
  const robin = { name: "Robin Exempel", email: "robin@example.com", language: "sv" } as const;
  const greeting = "Hej Kim! Här är de två bostäderna vi pratade om. Säg till vilken du vill se först.";
  const steps: StaffCommand[] = [
    { do: "invite", id: DEMO_CLIENT, contact, role: "member", homes: [first.id, second.id], key: { id: "forsta", hash: await hashCode("forsta") } },
    { do: "invite", id: "robin", contact: robin, role: "member", homes: [third.id], key: { id: "robin", hash: await hashCode("robin") } },
    { do: "person", id: DEMO_CLIENT, contact, roles: ["member", "seller"], homes: [{ id: third.id, as: "seller" }] },
    { do: "room", room: { id: DEMO_CLIENT, greeting, homes: [{ id: first.id, comment: "Den här har ljuset du letar efter.", addedAt: now() }, { id: second.id, addedAt: now() }] } },
    { do: "steps", steps: [{ id: "steg1", listingId: third.id, what: "Göra i ordning inför fotograferingen", who: "seller", on: inDays(3).slice(0, 10) }, { id: "steg2", listingId: third.id, what: "Fotografering", who: "adam", on: inDays(5).slice(0, 10) }] },
    { do: "ask-pictures", id: "bilder1", listingId: third.id, pictures: picturesToAsk(third).map(({ id, alt }) => ({ id, alt })) },
    { do: "ask-text", id: "text1", listingId: third.id, words: textToAsk(third) },
    { do: "update", update: { id: "ord1", listingId: third.id, text: "Fotografen är bokad. Jag kommer förbi dagen innan och hjälper till." } },
    { do: "viewing-key", key: { id: "hallen", hash: await hashCode(codes.viewing), code: codes.viewing }, listingId: second.id, until: inDays(300) },
    {
      do: "intake",
      intake: {
        id: "intag", personId: DEMO_CLIENT, address: "Provgatan 1", area: "taby", position: { lat: 59.444, lng: 18.069 }, rooms: 3, livingArea: 78, floor: 2, builtYear: 1998, elevator: true, outdoor: true,
        greeting: "Hej Kim! Så här tänker jag om ditt hem. Vi går igenom det tillsammans när vi ses.", meeting: inDays(4, 16), ideas: [{ id: "ide1", words: "Vi börjar i vardagsrummet, när solen står i väster." }],
        steps: [{ what: "Vi ses hemma hos dig" }, { what: "Fotografering", when: "Veckan efter" }, { what: "Annonsen går ut" }, { what: "Visningar" }], quotes: [], example: first.id, without: [],
      },
    },
    { do: "send-intake", id: "intag", key: { id: "intag", hash: await hashCode("intag") } },
    // A new key takes the place of the old ones, so the one to try comes last.
    { do: "key", personId: DEMO_CLIENT, key, greeting },
  ];
  let circle = steps.reduce((c, s) => applyStaff(c, s, ADAM, now()), { ...emptyCircle(), people: [adam] });
  // They were at a viewing the day before yesterday.
  circle = { ...circle, visits: [{ id: "besok", personId: DEMO_CLIENT, listingId: first.id, start: inDays(-2), createdAt: inDays(-4), checkedInAt: inDays(-2) }, { id: "besok2", personId: "robin", listingId: third.id, start: inDays(-3), createdAt: inDays(-4), checkedInAt: inDays(-3) }] };
  const everything = () => true;
  circle = applyClient(circle, DEMO_CLIENT, { do: "ask", id: "fraga1", kind: "question", listingId: first.id, text: "Går det att få se tvättstugan också?" }, everything, inDays(-1));
  circle = applyStaff(circle, { do: "answer", id: "fraga1", text: "Javisst, vi går ner dit tillsammans på visningen." }, ADAM, now());
  circle = applyClient(circle, "robin", { do: "plan", plan: { saved: [third.id], numbers: {}, places: [] } }, everything, now());
  circle = applyClient(circle, "robin", { do: "wish", wish: { id: "robins", areas: [] } }, everything, now());
  circle = applyClient(circle, "robin", { do: "feedback", visitId: "besok2", interest: "maybe" }, everything, now());
  return { ...circle, keys: circle.keys.map((k) => ({ ...k, ...(k.id === "nyckel" ? { again: true } : {}) })) };
}
