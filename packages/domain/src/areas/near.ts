/** Names and distances. Kept apart from the figures, so that a page can use them without carrying all the figures. */
export const AREA_NAMES = { taby: "Täby", osteraker: "Österåker", vallentuna: "Vallentuna", vaxholm: "Vaxholm", "upplands-vasby": "Upplands Väsby" } as const;
export type AreaKey = keyof typeof AREA_NAMES;
export const AREA_KEYS = Object.keys(AREA_NAMES) as AreaKey[];
export const areaOf = (municipality?: string): AreaKey | undefined => AREA_KEYS.find((k) => municipality?.toLocaleLowerCase("sv").startsWith(AREA_NAMES[k].toLocaleLowerCase("sv")));

export interface Point {
  lat: number;
  lng: number;
}
/** As the crow flies, in kilometres. Always said to be that: the way there is longer. */
export function distance(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}
export type Near<T> = T & { km: number };
/** The nearest first. A home near the border of its municipality may have its station in the next. */
export function nearest<T extends Partial<Point>>(from: Point, all: T[], most: number): Near<T & Point>[] {
  return all
    .flatMap((x) => (x.lat === undefined || x.lng === undefined ? [] : [{ ...(x as T & Point), km: distance(from, x as T & Point) }]))
    .sort((a, b) => a.km - b.km)
    .slice(0, most);
}
