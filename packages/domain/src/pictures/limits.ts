import { InputError } from "../library/read";
import { tidy, type Box, type Recipe } from "./recipe";

/** Why the tool says no. Each has a sentence in the Studio that explains it. */
export type Refusal = "damage" | "view" | "size" | "surroundings" | "hides-home" | "cut" | "area" | "wish";

export class RefusedError extends InputError {
  constructor(readonly refusal: Refusal) {
    super(`refused.${refusal}`);
  }
}

/** The largest single cover, the largest sum of them, and the least that must be left of a picture, in parts of its surface. */
export const LIMITS = { cover: 0.12, covers: 0.25, plate: 0.03, kept: 0.5, made: 0.85 } as const;

const TAKE_AWAY = String.raw`(?:ta(?:r|s|git)?\s+(?:\p{L}+\s+){0,3}?bort|tag\s+bort|sudda|radera|dölj|göm|maskera|retuschera|redigera\s+bort|städa\s+bort|få\s+bort|bli\s+av\s+med|slipp|laga|fixa|reparera|täck\s+(?:över|för)|remove|erase|hide|delete|cover\s+up|get\s+rid\s+of|clean\s+up|retouch|repair|fix|without|utan)`;
const FAULT = String.raw`(?:sprick|fukt|mögel|mögl|skad(?!e)|skavank|fläck|repor|repa\b|rost|läck|flagn|flagor|slit|hål(?:et|en)?\b|buckl|röta|rött(?:en|et)\s+trä|missfärg|defekt|crack|damp|mou?ld|damage|stain|scratch|rust|leak|peeling|wear\b|worn|hole|dent|rot\b|defect|flaw)`;
const OUTSIDE = String.raw`(?:grann|kraftledning|elledning|stolp|mast\b|masten|lyktstolp|väg(?:en|ar|arna)?\b|motorväg|järnväg|spår(?:et|en)?\b|bilar|bilen|parkering|soptunn|sopor|container|skylt|graffiti|klotter|byggkran|byggställning|byggarbet|fabrik|huset\s+(?:bakom|mittemot|bredvid)|husen|hus\s+(?:bakom|mittemot|bredvid)|neighbo|power\s*line|pole\b|pylon|road|motorway|highway|railway|cars?\b|parking|bins?\b|rubbish|sign\b|crane|scaffold|factory|building\s+(?:behind|opposite|next)|house\s+(?:behind|opposite|next)|skräp|affär|butik)`;
const ROOM = String.raw`(?:rum(?:met|men)?\b|vardagsrum|sovrum|badrum|kök(?:et)?\b|hall(?:en)?\b|bostad|lägenhet|yta(?:n)?\b|balkong|uteplats|room|kitchen|hall\b|flat\b|apartment|home\b|balcony|patio|area\b)`;
const RULES: [Refusal, RegExp][] = [
  ["damage", new RegExp(`${TAKE_AWAY}[^.]*?${FAULT}`, "iu")],
  ["damage", /(?:dölj|göm|hide|conceal|cover\s+up)[^.]*(?:fel|brist|problem|fault|issue)/iu],
  ["surroundings", new RegExp(`${TAKE_AWAY}[^.]*?${OUTSIDE}`, "iu")],
  ["view", /(?:utsikt|vy(?:n|er)?\b|\bview\b|utanför\s+fönst|outside\s+the\s+window|genom\s+fönst)/iu],
  ["view", /(?:havet?|sjön?|vattnet?|skärgård(?:en)?|skog(?:en)?|bergen?|the\s+sea|ocean|lake|water|forest|mountains?)[^.]*(?:utanför|i\s+bakgrunden|bakom|outside|in\s+the\s+background|behind)/iu],
  ["surroundings", /(?:\bhimme?l(?:en|n)?\b|\bmoln(?:en)?\b|\bgräs(?:et|matta|mattan)?\b|\bträd(?:et|en)?\b|sommar|vinter|\bsnö(?:n)?\b|säsong|solsken|\bsky\b|\bclouds?\b|\bgrass\b|\blawn\b|\btrees?\b|summer|winter|\bsnow\b|season|sunshine)/iu],
  ["size", /(?:rymligare|luftigare\s+rum|mer\s+(?:yta|rymd|golvyta)\b|högre\s+(?:i\s+)?tak|takhöjd|spacious|more\s+(?:floor\s+)?space|higher\s+ceiling|ceiling\s+height)/iu],
  ["size", new RegExp(String.raw`(?:större|bredare|längre|högre|vidga|förstora|utvidga|bygg\s+ut|bigger|larger|wider|longer|taller|enlarge|extend|expand)\s+(?:\p{L}+\s+){0,2}?${ROOM}|${ROOM}\s+(?:\p{L}+\s+){0,3}?(?:större|bredare|längre|högre|bigger|larger|wider|longer|taller)`, "iu")],
  ["size", /(?:(?:ta|riv|slå|öppna)\s*(?:bort|ut|upp|ner|ned)?\s+(?:\p{L}+\s+){0,3}?vägg|flytta\s+(?:\p{L}+\s+){0,2}?vägg|(?:remove|knock|take|tear|move)\s+(?:\w+\s+){0,3}?wall|(?:fler|större|more|larger|bigger)\s+(?:\p{L}+\s+){0,2}?(?:fönster|windows?)|takfönster|skylight)/iu],
];

/** Reads a wish before it goes anywhere, and says no to what would show another home than the one for sale. */
export function refusalOfWish(wish: string): Refusal | undefined {
  const text = wish.replace(/\s+/g, " ").trim();
  if (!text) return "wish";
  return RULES.find(([, re]) => re.test(text))?.[0];
}

const part = ([, , w, h]: Box) => (w * h) / 1e4;

/** What a recipe may not do, whoever asks for it. The Studio asks while Adam works, and the server asks again. */
export function refusalOf(recipe: Recipe): Refusal | undefined {
  const { hide, made, shape } = tidy(recipe);
  if (hide) {
    if (hide.some((h) => part(h.box) > LIMITS.cover || ((h.kind === "plate" || h.kind === "name") && part(h.box) > LIMITS.plate))) return "hides-home";
    if (hide.reduce((sum, h) => sum + part(h.box), 0) > LIMITS.covers) return "hides-home";
  }
  // Something must be left to see that it is the same room.
  if (made && part(made.area) > LIMITS.made) return "area";
  if (made?.tool === "possibility") {
    const no = refusalOfWish(made.says?.sv ?? "");
    if (no) return no;
  }
  if (shape?.crop && part(shape.crop) < LIMITS.kept) return "cut";
  return undefined;
}
