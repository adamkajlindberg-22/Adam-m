import { areaOf } from "../areas/near";
import type { Home, HomeSummary } from "../portal/model";
import type { Wish } from "./types";

/** `roomCount` must be said, since a listing calls it something else. */
type Seen = { roomCount: number | undefined } & Pick<Home | HomeSummary, "id" | "municipality" | "livingArea" | "price" | "monthlyFee" | "elevator" | "balcony" | "patio" | "status">;
/** What a home does not say never shuts it out. A home without a price may well be the right one. */
export function fits(home: Seen, w: Omit<Wish, "id" | "personId" | "createdAt">): boolean {
  const area = areaOf(home.municipality);
  if (home.status === "sold" || home.status === "withdrawn") return false;
  if (w.areas.length && !(area && w.areas.includes(area))) return false;
  const least = (has: number | undefined, wants: number | undefined) => has === undefined || wants === undefined || has >= wants;
  return (
    least(home.roomCount, w.rooms) &&
    least(home.livingArea, w.livingArea) &&
    least(w.price, home.price) &&
    least(w.fee, home.monthlyFee) &&
    !(w.elevator && home.elevator === false) &&
    !(w.outdoor && !home.balcony && !home.patio)
  );
}
