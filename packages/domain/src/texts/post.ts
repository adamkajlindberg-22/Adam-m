import type { PresentedListing } from "../listings/types";

/** What a post is told in the page's own words: the state of the sale, the time of a viewing, who sends it. */
export interface PostWords {
  /** "Snart till salu", or the time of the viewing the post is about. */
  opening: string;
  headline?: string;
  /** The home's page. */
  url?: string;
  /** The agent and the office, then how to reach them. Whoever advertises has to say who they are. */
  signed: string[];
}

/** A word to search for, made of a name: "Upplands Väsby" is "#upplandsväsby". */
export const tagOf = (name: string) => `#${name.toLocaleLowerCase("sv").replace(/[^\p{L}\p{N}]/gu, "")}`;

/** Places and what it is. No praise, and never more than can be read at a glance. */
export function tagsOf(h: PresentedListing): string[] {
  const kind = /bostadsrätt/i.test(h.tenure ?? "") ? "bostadsrätt" : /villa|radhus|kedjehus|parhus/i.exec(`${h.buildingType ?? ""}`)?.[0];
  const place = [h.area?.replace(/\s+(?:centralt|centrum|c)$/i, ""), h.city, h.municipality].filter((x): x is string => !!x);
  return [...new Set([...place, ...(kind ? [kind] : []), ...(h.status === "sold" ? [] : ["till salu"]), "Mäklarringen"].map(tagOf))].slice(0, 6);
}

const FORMAT = {
  sv: { number: new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 1 }), rooms: "rum", price: "Pris", fee: "Avgift", month: "kr/mån", floor: "Våning", of: "av", lift: "hiss", built: "Byggår", energy: "Energiklass", see: "Se hela bostaden:" },
  en: { number: new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }), rooms: "rooms", price: "Price", fee: "Monthly fee", month: "SEK", floor: "Floor", of: "of", lift: "lift", built: "Built in", energy: "Energy class", see: "See the whole home:" },
} as const;

/** The words under a post. Everything in it is a fact about the home or Adam's own headline. What is not known is left out. */
export function captionOf(h: PresentedListing, locale: "sv" | "en", words: PostWords): string {
  const f = FORMAT[locale];
  const n = (v: number) => f.number.format(v);
  const place = [...new Set([h.area, h.city ?? h.municipality])].filter(Boolean).join(", ");
  const size = [h.rooms && `${n(h.rooms)} ${locale === "en" && h.rooms === 1 ? "room" : f.rooms}`, h.livingArea && `${n(h.livingArea)} m²`].filter(Boolean).join(", ");
  const floor = h.floor === undefined ? "" : `${f.floor} ${n(h.floor)}${h.floors ? ` ${f.of} ${n(h.floors)}` : ""}${h.elevator ? `, ${f.lift}` : ""}`;
  const facts = [
    size,
    floor,
    h.price && h.status !== "sold" && `${f.price} ${n(h.price)} ${locale === "sv" ? "kr" : "SEK"}`,
    h.monthlyFee && h.status !== "sold" && `${f.fee} ${n(h.monthlyFee)} ${f.month}`,
    h.builtYear && `${f.built} ${h.builtYear}`,
    h.energyClass && `${f.energy} ${h.energyClass}`,
  ].filter(Boolean);
  return [
    `${words.opening}: ${h.address}${place ? `, ${place}` : ""}`,
    words.headline,
    facts.join("\n"),
    words.url && `${f.see} ${words.url}`,
    words.signed.join("\n"),
    tagsOf(h).join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");
}
