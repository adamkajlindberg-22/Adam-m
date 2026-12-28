import { hashCode, newCode, newPerson, NO_NOTICES, type Circle } from "@ljuset/domain";
import type { Db, Query } from "./db";
import type { Files } from "./files";
import { forgetPerson, loadForStaff, saveCircle } from "./people";

export const REVIEWER = "store-review";
/** A store looks at a new version within days, but Adam may send several before the first one is let in. */
const REVIEW_DAYS = 90;

/**
 * The account that those at Apple and Google try the app with. It belongs to nobody, and is counted nowhere.
 * Its key opens as many times as they need until it expires. Making a new one shuts the old.
 */
export async function openReviewer(db: Db, me: string, now = new Date().toISOString()): Promise<{ code: string; until: string }> {
  const code = newCode();
  const hash = await hashCode(code);
  const until = new Date(Date.parse(now) + REVIEW_DAYS * 86_400_000).toISOString();
  await db.as("portal_studio", async (q: Query) => {
    const before = await loadForStaff(q);
    const homes = await q<{ id: string }>("select listing_id as id from portal.published_homes where open and locale = 'sv' order by listing_id");
    const known = before.people.some((p) => p.id === REVIEWER);
    const person = { ...newPerson(REVIEWER, { name: "Store Review", language: "en" }, "member", now), notices: NO_NOTICES, trial: true };
    const after: Circle = {
      ...before,
      people: known ? before.people.map((p) => (p.id === REVIEWER ? { ...p, state: "active", trial: true } : p)) : [...before.people, person],
      rooms: known ? before.rooms : [...before.rooms, { id: REVIEWER, greeting: "This is a client's own room, made for whoever reviews the app.", homes: homes.slice(0, 3).map((h) => ({ id: h.id, addedAt: now })) }],
      // Something to open under Viewing, with the camera and the notes, though there may be no viewing to sign up for.
      visits: known || !homes[0] ? before.visits : [...before.visits, { id: `${REVIEWER}-visit`, personId: REVIEWER, listingId: homes[0].id, createdAt: now }],
      keys: [...before.keys.map((k) => (k.personId === REVIEWER && !k.revokedAt ? { ...k, revokedAt: now } : k)), { id: `${REVIEWER}-${hash.slice(0, 12)}`, kind: "personal", hash, personId: REVIEWER, createdAt: now, expiresAt: until, again: true }],
    };
    await saveCircle(q, before, after);
  }, me);
  return { code, until };
}
/** When the app is out there is no reason to keep the door open. */
export const closeReviewer = (db: Db, me: string, files?: Files) => forgetPerson(db, me, REVIEWER, files);
