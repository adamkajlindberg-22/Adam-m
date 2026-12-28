import { AREA_KEYS } from "../areas/near";
import { fail, filled, flag, id, list, number, object, oneOf, readFile, text, when } from "../library/read";
import type { Home, Picture } from "../portal/model";
import { newPerson, type Contact } from "./person";
import { buyersLike } from "./wishes";
import { INTAKE_PARTS, type Circle, type Intake, type IntakeIdea, type OwnPicture } from "./types";

/** What Adam writes. A picture from a home on the portal is only pointed out: what it looks like is looked up. */
export type IntakeDraft = Omit<Intake, "ideas" | "createdAt" | "sentAt" | "openedAt" | "outcome" | "buyers"> & {
  ideas: { id: string; words: string; own?: OwnPicture; from?: { home: string; picture: string } }[];
};
/** Finds a picture as it is shown on the page of an open home. */
export type Look = (home: string, picture: string) => IntakeIdea["shown"] | undefined;

export const lookIn =
  (homes: Home[]): Look =>
  (home, picture) => {
    const found = homes.find((h) => h.id === home);
    const shown = found && picturesOfHome(found).find((p) => p.id === picture);
    return shown && { home, address: found.address, picture: shown };
  };
/** Every picture on the page of a home once, in the order it is met. */
export function picturesOfHome(h: Pick<Home, "hero" | "walk" | "surroundings">): Picture[] {
  const all = [h.hero, ...h.walk.flatMap((r) => r.pictures), ...h.surroundings];
  return all.filter((p, i) => all.findIndex((q) => q.id === p.id) === i);
}

export const draftOf = ({ ideas, createdAt: _c, sentAt: _s, openedAt: _o, outcome: _u, buyers: _b, ...kept }: Intake): IntakeDraft => ({
  ...kept,
  ideas: ideas.map(({ shown, ...idea }) => ({ ...idea, ...(shown ? { from: { home: shown.home, picture: shown.picture.id } } : {}) })),
});

/** Saves the presentation. Whoever it is for gets an account at once, and a key first when it is sent. */
export function keepIntake(circle: Circle, draft: IntakeDraft, contact: Contact | undefined, look: Look | undefined, now: string): Circle {
  const old = circle.intakes.find((i) => i.id === draft.id);
  if (old && old.personId !== draft.personId) fail("intake.personId");
  const known = circle.people.find((p) => p.id === draft.personId);
  if (known && contact) fail("contact");
  if (!known && !contact) fail("intake.personId");
  if (known?.state === "leaving") fail("intake.personId");
  const ideas = draft.ideas.map(({ from, ...idea }): IntakeIdea => {
    if (!from) return idea;
    // What has been shown once stays as it was, even when that home has left the portal.
    const before = old?.ideas.find((i) => i.shown?.home === from.home && i.shown.picture.id === from.picture)?.shown;
    return { ...idea, shown: look?.(from.home, from.picture) ?? before ?? fail("intake.ideas") };
  });
  const person = known ?? newPerson(draft.personId, contact!, "resident", now);
  const people = !known ? [...circle.people, person] : known.roles.includes("resident") ? circle.people : circle.people.map((p) => (p === known ? { ...p, roles: [...p.roles, "resident" as const] } : p));
  const next: Intake = { ...draft, ideas, createdAt: old?.createdAt ?? now, ...(old?.sentAt ? { sentAt: old.sentAt } : {}), ...(old?.openedAt ? { openedAt: old.openedAt } : {}), ...(old?.outcome ? { outcome: old.outcome } : {}) };
  return { ...circle, people, intakes: old ? circle.intakes.map((i) => (i === old ? next : i)) : [...circle.intakes, next] };
}

/** As the one it was made for sees it: only when it has been sent, never what Adam thinks of it, and with the queue as it is today. */
export const intakesFor = (circle: Circle, personId: string): Intake[] =>
  circle.intakes
    .filter((i) => i.personId === personId && i.sentAt)
    .map(({ outcome: _o, ...i }) => ({ ...i, ...(i.without.includes("buyers") ? {} : { buyers: buyersLike(circle, i, (p) => p === personId) }) }));

const own = object({ file: readFile, width: number(1, 1e5), height: number(1, 1e5) }, ["file", "width", "height"]);
export const readIntake = object(
  {
    id, personId: id, address: filled(160), area: oneOf(...AREA_KEYS), position: object({ lat: number(-90, 90), lng: number(-180, 180) }, ["lat", "lng"]),
    rooms: number(1, 30), livingArea: number(1, 2000), floor: number(-3, 60), builtYear: number(1500, 2100), elevator: flag, outdoor: flag,
    greeting: text(4000), voice: object({ file: readFile, seconds: number(0, 600) }, ["file", "seconds"]), meeting: when, plan: own,
    ideas: list(object({ id, words: text(1000), own, from: object({ home: id, picture: id }, ["home", "picture"]) }, ["id", "words"]), 20),
    steps: list(object({ what: filled(300), when: text(120) }, ["what"]), 20),
    quotes: list(id, 12), example: id, without: list(oneOf(...INTAKE_PARTS), INTAKE_PARTS.length),
  },
  ["id", "personId", "address", "ideas", "steps", "quotes", "without"],
);
