import type { Listing } from "./types";

/**
 * Every fact Adam can write himself: the whole form for a home of his own, and corrections on an imported one.
 * `column` is the heading in an import file. The labels on screen live with the other words.
 */
interface Spec {
  kind: "money" | "number" | "year" | "text" | "long" | "lines" | "paragraphs" | "yesno" | "choice";
  group: "text" | "sale" | "size" | "house" | "association" | "area";
  column: string;
  options?: readonly string[];
  /** The address belongs to the source. It is only written for a home of Adam's own. */
  ownOnly?: true;
}

export const FACTS = {
  address: { kind: "text", group: "sale", column: "Adress", ownOnly: true },
  area: { kind: "text", group: "sale", column: "Område", ownOnly: true },
  city: { kind: "text", group: "sale", column: "Ort", ownOnly: true },
  municipality: { kind: "text", group: "sale", column: "Kommun", ownOnly: true },
  status: { kind: "choice", group: "sale", column: "Status", options: ["coming", "for-sale", "bidding", "reserved", "sold"] },
  price: { kind: "money", group: "sale", column: "Pris" },
  monthlyFee: { kind: "money", group: "sale", column: "Avgift per månad" },
  feeIncludes: { kind: "long", group: "sale", column: "Ingår i avgiften" },
  operatingCost: { kind: "money", group: "sale", column: "Driftkostnad per år" },
  headline: { kind: "long", group: "text", column: "Rubrik" },
  highlights: { kind: "lines", group: "text", column: "Punkter" },
  description: { kind: "paragraphs", group: "text", column: "Beskrivning" },
  livingArea: { kind: "number", group: "size", column: "Boarea" },
  rooms: { kind: "number", group: "size", column: "Rum" },
  bedrooms: { kind: "text", group: "size", column: "Sovrum" },
  floor: { kind: "number", group: "size", column: "Våning" },
  floors: { kind: "number", group: "size", column: "Antal våningar" },
  elevator: { kind: "yesno", group: "size", column: "Hiss" },
  balcony: { kind: "yesno", group: "size", column: "Balkong" },
  patio: { kind: "yesno", group: "size", column: "Uteplats" },
  outdoorNote: { kind: "long", group: "size", column: "Om balkong och uteplats" },
  parkingNote: { kind: "long", group: "size", column: "Parkering" },
  tenure: { kind: "text", group: "house", column: "Upplåtelseform" },
  buildingType: { kind: "text", group: "house", column: "Byggnad" },
  builtYear: { kind: "year", group: "house", column: "Byggår" },
  heating: { kind: "text", group: "house", column: "Uppvärmning" },
  ventilation: { kind: "text", group: "house", column: "Ventilation" },
  windows: { kind: "text", group: "house", column: "Fönster" },
  broadband: { kind: "long", group: "house", column: "Bredband" },
  renovations: { kind: "long", group: "house", column: "Renoveringar" },
  energyClass: { kind: "choice", group: "house", column: "Energiklass", options: ["A", "B", "C", "D", "E", "F", "G"] },
  "association.name": { kind: "text", group: "association", column: "Förening" },
  "association.orgNumber": { kind: "text", group: "association", column: "Organisationsnummer" },
  "association.taxStatus": { kind: "choice", group: "association", column: "Äkta förening", options: ["genuine", "non-genuine"] },
  "association.homes": { kind: "number", group: "association", column: "Lägenheter i föreningen" },
  netDebt: { kind: "money", group: "association", column: "Andel av föreningens lån" },
  "association.about": { kind: "long", group: "association", column: "Om föreningen" },
  "association.renovations": { kind: "long", group: "association", column: "Föreningens renoveringar" },
  "areaTexts.about": { kind: "long", group: "area", column: "Om området" },
  "areaTexts.service": { kind: "long", group: "area", column: "Service i området" },
  "areaTexts.transport": { kind: "long", group: "area", column: "Kommunikationer" },
  "areaTexts.other": { kind: "long", group: "area", column: "Skola och omgivning" },
  "areaTexts.parking": { kind: "long", group: "area", column: "Parkering i området" },
} as const satisfies Record<string, Spec>;

export type FactKey = keyof typeof FACTS;
export type FactValue = string | number | boolean | string[];
export type FactValues = Partial<Record<FactKey, FactValue>>;
export const FACT_KEYS = Object.keys(FACTS) as FactKey[];
export const FACT_GROUPS = ["text", "sale", "size", "house", "association", "area"] as const;
export const factSpec = (key: FactKey): Spec => FACTS[key];

const NAMES = new Set<FactKey>(["address", "area", "city", "municipality", "association.name", "association.orgNumber"]);
/** Written in words, and so in need of a translation. Names stay as they are. */
export const isWords = (key: FactKey) => ["text", "long", "lines", "paragraphs"].includes(factSpec(key).kind) && !NAMES.has(key);

/** Where a fact stands: a field of the home, a field of its association, or a text about the area of one kind. */
type AreaText = Listing["areaTexts"][number];
const parts = (key: string) => key.split(".") as [keyof Listing, string?];

export function factOf(listing: Listing, key: FactKey): FactValue | undefined {
  const [first, second] = parts(key);
  if (first === "areaTexts") return listing.areaTexts.find((t) => t.kind === second)?.text;
  const value = second ? (listing[first] as Record<string, unknown> | undefined)?.[second] : listing[first];
  return Array.isArray(value) && !value.length ? undefined : (value as FactValue | undefined);
}

export const factsOf = (listing: Listing): FactValues =>
  Object.fromEntries(FACT_KEYS.flatMap((key) => (factOf(listing, key) === undefined ? [] : [[key, factOf(listing, key)]])));

/** A copy of the home with these facts in place. A key without a value takes the fact away. */
export function withFacts(listing: Listing, values: FactValues): Listing {
  const next = { ...listing } as Record<string, unknown>;
  for (const [key, value] of Object.entries(values)) {
    const [first, second] = parts(key);
    if (first === "areaTexts") {
      const texts = next.areaTexts as AreaText[];
      const text = { kind: second, text: value } as AreaText;
      const known = texts.some((t) => t.kind === second);
      next.areaTexts = value === undefined ? texts.filter((t) => t.kind !== second) : known ? texts.map((t) => (t.kind === second ? text : t)) : [...texts, text];
    } else if (second) {
      const { [second]: _old, ...rest } = (next[first] ?? {}) as Record<string, unknown>;
      next[first] = value === undefined ? rest : { ...rest, [second]: value };
    } else if (value !== undefined) next[first] = value;
    else if (Array.isArray(next[first])) next[first] = [];
    else delete next[first];
  }
  return next as unknown as Listing;
}

const YES = /^(ja|yes|x|sant|true|1)$/i;
const NO = /^(nej|no|falskt|false|0)$/i;
const CHOICES: Record<string, string> = {
  "snart till salu": "coming", kommande: "coming", "till salu": "for-sale", "budgivning pågår": "bidding", budgivning: "bidding", reserverad: "reserved", såld: "sold",
  ja: "genuine", äkta: "genuine", nej: "non-genuine", oäkta: "non-genuine",
};

/**
 * Reads what someone typed or what stood in a file. Undefined means empty.
 * Throws when the text cannot be that kind of fact, so a wrong value is never saved as something else.
 */
export function readFact(key: FactKey, text: string): FactValue | undefined {
  const { kind, options } = factSpec(key);
  const value = text.replace(/\r\n?/g, "\n").trim();
  if (!value) return undefined;
  switch (kind) {
    case "money":
    case "number":
    case "year": {
      const n = Number(value.replace(/(kr|kronor|m²|m2|kvm|st)\.?$/i, "").replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
      const fits = Number.isFinite(n) && n >= 0 && (kind !== "year" || (Number.isInteger(n) && n >= 1000 && n <= 2100)) && (kind !== "money" || n < 1e10);
      if (!fits) throw new RangeError(key);
      return kind === "money" ? Math.round(n) : n;
    }
    case "yesno":
      if (YES.test(value)) return true;
      if (NO.test(value)) return false;
      throw new RangeError(key);
    case "choice": {
      const found = options!.find((o) => o.toLowerCase() === value.toLowerCase()) ?? CHOICES[value.toLocaleLowerCase("sv")];
      if (!found || !options!.includes(found)) throw new RangeError(key);
      return found;
    }
    case "lines":
      return value.split(/\n+/).map((l) => l.replace(/^[+•-]\s*/, "").trim()).filter(Boolean);
    case "paragraphs":
      return value.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
    default:
      return value;
  }
}

/** The other way round, for a form field. */
export function writeFact(key: FactKey, value: FactValue | undefined): string {
  if (value === undefined) return "";
  if (Array.isArray(value)) return value.join(factSpec(key).kind === "lines" ? "\n" : "\n\n");
  if (typeof value === "boolean") return value ? "ja" : "nej";
  return typeof value === "number" ? String(value).replace(".", ",") : value;
}
