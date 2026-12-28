import { areaOf } from "../areas/near";
import type { Home, HomeSummary } from "../portal/model";
import type { Circle, Likeness, Wish } from "./types";

/** `roomCount` must be said, since a listing calls it something else. */
type Seen = { roomCount: number | undefined } & Pick<Home | HomeSummary, "id" | "municipality" | "livingArea" | "price" | "monthlyFee" | "elevator" | "balcony" | "patio" | "status">;
type Wanted = Omit<Wish, "id" | "personId" | "createdAt">;

export function likenessOf(home: Omit<Seen, "id" | "status">): Likeness {
  const area = areaOf(home.municipality);
  return { ...(area ? { area } : {}), rooms: home.roomCount, livingArea: home.livingArea, price: home.price, fee: home.monthlyFee, elevator: home.elevator, outdoor: !!home.balcony || !!home.patio };
}
/** What is not said of a home never shuts it out. The database counts in the same way, in `portal.suits`. */
export function suits(home: Likeness, w: Wanted): boolean {
  if (w.areas.length && !(home.area && w.areas.includes(home.area))) return false;
  const least = (has: number | undefined, wants: number | undefined) => has === undefined || wants === undefined || has >= wants;
  return least(home.rooms, w.rooms) && least(home.livingArea, w.livingArea) && least(w.price, home.price) && least(w.fee, home.fee) && !(w.elevator && home.elevator === false) && !(w.outdoor && home.outdoor === false);
}
/** A home without a price may well be the right one. */
export const fits = (home: Seen, w: Wanted): boolean => home.status !== "sold" && home.status !== "withdrawn" && suits(likenessOf(home), w);

/**
 * The buyers' queue: how many people have a search in the portal right now that a home like this one answers.
 * Each person counts once, and nobody who works here or sells this very home counts at all.
 */
export function buyersLike(circle: Circle, home: Likeness, besides: (personId: string) => boolean = () => false): number {
  const counted = new Set(circle.people.filter((p) => p.state === "active" && !p.roles.some((r) => r === "owner" || r === "assistant") && !besides(p.id)).map((p) => p.id));
  return new Set(circle.wishes.filter((w) => counted.has(w.personId) && suits(home, w)).map((w) => w.personId)).size;
}
