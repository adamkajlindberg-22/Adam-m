import type { RateSource } from "../finance/rates";
import type { Both } from "../knowledge/types";
import { AREA_KEYS, nearest, type AreaKey, type Near, type Point } from "./near";
import seed from "./areas.json" with { type: "json" };

export interface Metric {
  key: string;
  label: Both;
  value: number;
  unit: Both;
  period: string;
  source: RateSource;
  note?: Both;
}
export interface School {
  id: string;
  name: string;
  years?: string;
  principal: "kommunal" | "enskild" | string;
  locality?: string;
  lat?: number;
  lng?: number;
}
export interface Station {
  name: string;
  kind: "train" | "boat";
  lat: number;
  lng: number;
}
export interface AreaFacts {
  metrics: Metric[];
  schools: School[];
  stations: Station[];
}
const data = seed as unknown as { checkedAt: string; areas: Record<AreaKey, AreaFacts>; county: Metric[]; country: Metric[]; schoolSource: RateSource; placeSource: RateSource };
export * from "./near";
export const AREA_FACTS = data.areas;
export const COUNTY = data.county;
export const COUNTRY = data.country;
export const SCHOOL_SOURCE = data.schoolSource;
export const PLACE_SOURCE = data.placeSource;

/** Where many in these areas go. Positions from the same open map data as the stations. */
const DESTINATIONS: Known[] = [
  { name: "Stockholms centralstation", lat: 59.3301, lng: 18.0582 },
  { name: "Danderyds sjukhus", lat: 59.3934, lng: 18.0385 },
  { name: "Karolinska universitetssjukhuset, Solna", lat: 59.3483, lng: 18.0304 },
  { name: "KTH", lat: 59.3479, lng: 18.0726 },
  { name: "Stockholms universitet", lat: 59.3624, lng: 18.0608 },
  { name: "Kista galleria", lat: 59.4024, lng: 17.9465 },
  { name: "Mall of Scandinavia", lat: 59.3702, lng: 18.0033 },
  { name: "Solna centrum", lat: 59.3592, lng: 18.0012 },
  { name: "Mörby centrum", lat: 59.3978, lng: 18.0367 },
  { name: "Täby centrum", lat: 59.4442, lng: 18.0729 },
  { name: "Åkersberga centrum", lat: 59.4801, lng: 18.2973 },
  { name: "Väsby centrum", lat: 59.5186, lng: 17.9118 },
  { name: "Sollentuna centrum", lat: 59.4285, lng: 17.9514 },
];
export interface Known {
  name: string;
  lat: number;
  lng: number;
}
/** Everything that can be measured from by its name, in the order of the alphabet. */
export const knownPlaces = (): Known[] =>
  [...DESTINATIONS, ...allStations(), ...allSchools().filter(isCompulsory)]
    .flatMap((x) => (x.lat === undefined || x.lng === undefined ? [] : [{ name: x.name, lat: x.lat, lng: x.lng }]))
    .filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i)
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));

export const allStations = () => AREA_KEYS.flatMap((k) => AREA_FACTS[k].stations);
export const allSchools = () => AREA_KEYS.flatMap((k) => AREA_FACTS[k].schools);
/** Schools for children up to sixteen, which is what a family asks about. */
export const isCompulsory = (s: School) => !/gymnasi/i.test(s.name) && !!s.years;

/** What lies nearest a home, in any of the municipalities. As the crow flies. */
export interface NearPlaces {
  stations: Near<{ name: string }>[];
  schools: Near<{ name: string }>[];
}
export function nearHome(at: Point, most = 3): NearPlaces {
  const brief = (x: Near<{ name: string }>) => ({ name: x.name, km: x.km });
  return { stations: nearest(at, allStations(), most).map(brief), schools: nearest(at, allSchools().filter(isCompulsory), most).map(brief) };
}
