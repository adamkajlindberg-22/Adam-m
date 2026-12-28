import { nearest, areaOf, type AreaKey, type Near } from "../areas/near";
import { AREA_FACTS, allSchools, allStations, isCompulsory, knownPlaces, type Known, type School, type Station } from "../areas/index";
import type { AssociationReport } from "../association/types";
import { FACT_KEYS, factOf, factSpec, type FactKey, type FactValues } from "../listings/facts";
import type { ListingOverride, PresentedListing } from "../listings/types";
import { present, type HomeRecord, type Library } from "../library/library";
import { versionInUse } from "../pictures/versions";

/** Where a claim stands. Told as data, so that the page can say it in either language. */
export type Proof =
  | { kind: "fact"; key: FactKey; value: string | number | boolean }
  | { kind: "picture"; id: string; text: string }
  | { kind: "rooms"; count: number }
  | { kind: "report"; year: number; debt?: number; saving?: number }
  | { kind: "school"; name: string; years?: string; km?: number }
  | { kind: "station"; name: string; train: boolean; km: number }
  | { kind: "place"; name: string; km: number }
  | { kind: "register"; area: AreaKey; key: string; value: number; period: string }
  | { kind: "adam" };

/** Everything that may be said about a home because it is known. Adam's own sales texts are not among it: they are what is checked. */
export interface Ground {
  home: PresentedListing;
  /** The home's facts in Adam's words or the source's, where a phrase can be looked up. */
  notes: { key: FactKey; text: string }[];
  /** What the pictures show. A picture that has been changed proves nothing. */
  seen: { id: string; text: string }[];
  report?: AssociationReport;
  area?: AreaKey;
  schools: Near<School & { lat: number; lng: number }>[];
  stations: Near<Station>[];
  /** Everything else with a name that a distance can be measured to. */
  places: Near<Known>[];
  /** Years are held against this one. */
  year: number;
}

/** Texts that sell. They are checked and never prove anything. */
export const SALES: FactKey[] = ["headline", "highlights", "description", "areaTexts.about", "areaTexts.service", "areaTexts.transport", "areaTexts.other", "areaTexts.parking"];

export function groundOf(library: Library, record: Pick<HomeRecord, "stored" | "source"> , edit: ListingOverride, facts: FactValues, year: number): Ground {
  const home = present({ ...record.stored.listing }, { ...edit, set: { ...edit.set, ...facts } });
  const texts = FACT_KEYS.flatMap((key) => {
    const value = SALES.includes(key) || !["text", "long"].includes(factSpec(key).kind) ? undefined : factOf(home, key);
    return typeof value === "string" ? [{ key, text: value }] : [];
  });
  // The association's own parking, shared rooms and fee say as much as the home's, but have no field of their own in the Studio.
  const { sharedSpaces, parking, feeInformation, broadband } = home.association ?? {};
  for (const [key, text] of [["association.about", sharedSpaces], ["parkingNote", parking], ["feeIncludes", feeInformation], ["broadband", broadband]] as const) if (text) texts.push({ key, text });
  const changed = (id: string) => !!home.altered[id] || !!versionInUse(library, home.versions, id)?.label || !!library.media[id]?.declared;
  const reports = home.documents.flatMap((d) => (d.kind === "annual-report" && library.documents[d.id]?.report ? [library.documents[d.id]!.report!] : []));
  const area = areaOf(home.municipality);
  const from = home.position;
  return {
    home,
    notes: texts,
    seen: home.media.flatMap((m) => {
      const text = home.alt[m.id] ?? m.caption;
      return m.kind === "photo" && text && !changed(m.id) ? [{ id: m.id, text }] : [];
    }),
    ...(reports.length ? { report: reports.sort((a, b) => b.year - a.year)[0] } : {}),
    ...(area ? { area } : {}),
    schools: from ? nearest(from, allSchools().filter(isCompulsory), 40) : [],
    stations: from ? nearest(from, allStations(), 12) : [],
    places: from ? nearest(from, knownPlaces(), 60) : [],
    year,
  };
}
export const areaFacts = (area: AreaKey) => AREA_FACTS[area];
