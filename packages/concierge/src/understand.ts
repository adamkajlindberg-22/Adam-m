import { AREA_KEYS, AREA_NAMES, areaOf, type AreaKey, type Entry, type Home } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { answerBound, boundOf, goesOn, type Bound } from "./bounds";
import { amountsIn, figuresIn } from "@ljuset/domain";
import { words } from "@ljuset/domain";
import { areaMetrics, areaSchools, areasSideBySide, areaWords, aroundHere, association, contact, cost, documentsAskedFor, events, facetsFor, homeFacts, homes, knowledge, near, ranks, roomPicture, saleTax, searchDocuments, type CostInput, type Ctx, type SaleQuestion } from "./tools";
import type { Evidence, Turn } from "./types";

export interface Gathered {
  /** The best first. When no model is asked these are the answer. */
  best: Evidence[];
  /** Also worth knowing for whoever writes the answer. */
  more: Evidence[];
  home?: Home;
  bound?: Bound;
  /** Nothing in the sources fits. */
  lost?: boolean;
  /** The question is about a home, but not which. */
  which?: boolean;
}

const low = (s: string) => s.toLocaleLowerCase("sv").replace(/\s+/g, " ");
const street = (h: Home) => low(h.address).replace(/\s*\d.*$/, "");

/** The homes that are named, by street or by a place where only one of them lies. */
export function homesNamed(q: string, all: Home[]): Home[] {
  const byStreet = all.filter((h) => q.includes(street(h)));
  const exact = byStreet.filter((h) => q.includes(low(h.address)));
  if (exact.length) return [...new Set([...exact, ...byStreet.filter((h) => !exact.some((e) => street(e) === street(h)))])];
  if (byStreet.length) return byStreet;
  const alone = (key: (h: Home) => string | undefined) => all.filter((h) => key(h) && q.includes(low(key(h)!)) && all.filter((x) => key(x) === key(h)).length === 1);
  return alone((h) => h.area).length ? alone((h) => h.area) : [];
}
const areasNamed = (q: string): AreaKey[] => [...AREA_KEYS.filter((k) => q.includes(low(AREA_NAMES[k]))), ...(/åkersberga/.test(q) && !q.includes("österåker") ? (["osteraker"] as const) : []), ...(/\bväsby\b/.test(q) && !q.includes("upplands väsby") ? (["upplands-vasby"] as const) : [])];

const ABOUT_ONE = words(/\b(den|det|denna|detta|här|lägenheten|bostaden|huset|föreningen|this|it|the (flat|home|apartment|building|association|fee|price))\b|avgiften|priset|visningen|balkongen|föreningens/);
const HOMES = words(/bostäder(na)?|lägenheter(na)?|objekt(en)?|homes|flats|apartments/);
const GENERAL = /vad (betyder|innebär|menas|kallas)|vad är (en|ett|skillnad|syftet|meningen|k\d)|vad är \p{L}+(ad|ing|ion|avgift|lån|löfte|drag|skov|tak|rätt|fart|plan|statt|förening|ränta)\?|hur (fungerar|räknas|beräknas|mäts|läser)|varför |hur ofta (?!går|gar|kör|avgår)|vems (jobb|ansvar|sak)|vad gör det för skillnad|vad händer (om|när)|hur (dåligt|illa|farligt|vanligt) är|vem (ansvarar|bestämmer|betalar)|vilka regler|vad gäller|what (is an?|does .* mean|are the rules)|how (does|do|is|are) |how often (?!do|does)|what happens (if|when)|why |who (is responsible|decides|pays)/u;
const COST = words(/betala\w*.{0,30}(per månad|i månaden)|pay.{0,30}(a|per) month|månadskostnad|kosta\w*.{0,40}(i månaden|per månad|månadsvis|varje månad)|(i månaden|per månad).{0,30}(totalt|allt|kosta|räkna)|kontantinsats|hur mycket (får|kan|måste|behöver) (jag|vi) (låna|spara|lägga|betala)|räkna (ut|på)|boendekostnad|råd med|totalt? (i|per) månad|vad (landar|hamnar)|monthly (cost|payment)|per month|a month|down ?payment|afford|hur dyr\w*|how expensive|cost me|\blåna\b.{0,30}\d|\d.{0,24}ränta|ränta.{0,24}\d|interest.{0,16}\d/);
const SALE = words(/(köpt|köpte|bought|paid).{0,90}(skatta|skatten|\btax)|(sälj|sålt|sålde|vinst|reavinst|flyttvinst|sell|sold|capital gain).{0,90}(skatt|vinst|tax|gain|kvar)|(skatt|tax).{0,90}(sälj|sålt|sålde|vinst|sell|sold|gain)|vinstskatt|reavinst|(köpt|köpte|bought|paid).{0,140}(skatteverket|\bskatt)/);
const CLUB = words(/ränt\w*.{0,60}(avgift|avig?ft|förening)|förening\w*.{0,24}(\blån\b|skuld)|föreningens? (ekonomi|skuld|lån|belån|nyckeltal|sparande|årsredovis)|(ekonomi|skuld|belån|lån|skulder|nyckeltal)\w*.{0,24}förening|skuldsätt|räntekänslig|föreningskollen|(hur|mår|bra|stabil|sund|stark|god|rik|fattig|högt|lågt).{0,30}förening|förening\w*.{0,20}(mår|stabil|sund|belånad|ekonomi)|avgift\w*.{0,30}(höj|sänk|öka|stig|gick upp|gått upp)|(gick|gått|går).{0,30}avgift\w*.{0,8}\bupp|(höj|sänk|öka)\w*.{0,20}avgift|fråga.{0,20}styrelsen|frågor.{0,30}styrelsen|sparande per|skuld per|association.{0,30}(finance|debt|loan|econom|healthy|doing)|(debt|loans?|finances).{0,24}association|ask the board|fee.{0,20}(rise|raise|increase|go up)/);
/** Asked for by name, these are facts of their own and not a judgement of the whole association. */
const NARROW = new Set(["genuine", "land", "legal-entity", "shared-ownership", "transfer-fee", "pledge-fee", "insurance", "homes-count", "association-name", "parking", "laundry", "storage", "broadband", "pipes", "renovations", "net-debt", "share", "fee-includes"]);
const NEAR = words(/hur (långt|nära)|närmast|närmsta|avstånd|gångavstånd|close to|promenad|i närheten|\bnära\b|nearby|\bnear\b|how (far|close)|nearest|closest|distance|walking/);
const STATION = words(/station|\btåg|roslagsban|tunnelban|pendeltåg|\bbåt|färj|kommunikation|kollektiv|train|metro|ferry|boat/);
const SCHOOL = words(/(?<!för)skol|(?<!pre)school/);
const LIST = words(/vilk(a|en|et) (av )?(era |dina |adams |de )?(bostad|bostäder|lägenhet|lägenheter|objekt|hem|bostadsrätt|har\b|är\b|ligger)|finns (det )?(någon|något|några|en|ett|fler)|vad har (ni|du|adam)\b|har (ni|du|adam) (någon|något|några|en|ett|fler|\d)|(bostäder|lägenheter|objekt) (finns|har|till salu)|visa (alla )?bostäder|vad (har|finns).{0,16}till salu|letar efter|söker|(which|what) (home|flat|apartment|propert)|do you have (any|a)|are there any|homes for sale|looking for/);
const SHOW = words(/\bvisa\b|\bbild(er)?\b|hur ser .{0,40} ut|planritning|show me|picture|photo|look like|floor ?plan/);
const COMPARE = words(/\bjämför(a|else)?\b|skillnad(en|er)? mellan|compare|difference between|\bversus\b|\bvs\b/);
const REACH = words(/get (a )?(hold of|in touch)|\b(telefon\w*|nummer|mejl\w*|e-?post|mail\w*|ringa?|ringer|kontakt\w*|nå|når|träffa|prata med|boka)\b.{0,30}(\badam|mäklar|värdering)|(\badam\b|mäklar)\w*.{0,24}(nummer|telefon|mejl|mail|kontor)|vem är (adam|mäklaren)|hur (når|kontaktar) jag (er|dig)|\b(phone|call|reach|contact|email|meet|talk to)\b.{0,24}(adam|agent)|who is (adam|the agent)|boka (en )?värdering|book a valuation/);
const EVENTS = words(/polis(?!.{0,60}(siffr|statistik|anmäl))|vad (har )?(hänt|hände|händer)\b(?! (?:om|med|när|då|ifall|vid)\b).{0,40}(i|på) (?!med|om|när|vid)|blåljus|utryckning|senaste händels|what('s| has)? happen(ed|ing) in|police(?!.{0,60}(figure|statistic|report))/);
/** Asked about a place as such, and not about something in it that no source counts. */
const PLACE = words(/område|omgivning|grannskap|\bbo i\b|att bo\b|\bhur är\b|berätta|beskriv|trivs|\bnatur|\bbad|känsla|barnvänlig|hurdan|what('s| is) .{0,30} like|living in|to live|tell me|about|neighbo|surround|nature/);
/** What costs money without being a home. */
const OTHER_COSTS = words(/flytt(?!ar|a\b|ade|at)|försäkr|hantverk|\bstäd(ning|hjälp|firma)|\belpris|biljett|taxi|parkering|moving (company|firm|van)|remov(al|er)|insurance|cleaning|ticket|builder/);
const EVERYWHERE = words(/kommunerna|vilken kommun\b|(era|alla|dina) kommuner|the municipalities|which municipality/);
const AROUND = words(/i kommunen|kommunens|häromkring|i trakten|häruppe|the municipality|around here/);

function costInput(q: string): CostInput {
  const out: CostInput = {};
  const rate = /(\d+(?:[.,]\d+)?)\s*(?:%|procent|percent)/.exec(q);
  if (rate && /ränt|interest|rate/.test(q)) out.interest = Number(rate[1]!.replace(",", "."));
  else if (rate && /kontant|insats|down/.test(q)) out.down = -Number(rate[1]!.replace(",", "."));
  for (const a of amountsIn(q)) {
    const before = q.slice(Math.max(0, a.at - 34), a.at);
    // What someone earns is no price.
    if (/(tjänar|\blön\w*|inkomst\w*|\bearn|salary|income)\b[^,.]{0,24}$/.test(before)) continue;
    const after = q.slice(a.at, a.at + 25);
    if (/kontant|insats|spar(at|ade)|har\b|\bhave\b|lägger|down|saved|deposit/.test(before) || /kontant|insats|down|saved|sparat|eget/.test(after)) out.down ??= a.value;
    else if (/lån|bolån|borrow|loan|mortgage/.test(before)) out.loan ??= a.value;
    else out.price ??= a.value;
  }
  if (/\b(vi|oss|två|both|we)\b/.test(q)) out.buyers = 2;
  return out;
}
function saleInput(q: string): SaleQuestion | undefined {
  const all = amountsIn(q);
  if (all.length < 2) return undefined;
  const out: Partial<SaleQuestion> = {};
  for (const [i, a] of all.entries()) {
    const before = q.slice(i ? all[i - 1]!.at : 0, a.at);
    const last = [...before.matchAll(/köpt|köpte|inköp|bought|sålt|sålde|sälj|sold|sell|renover|förbättr|improve|arvode|fee|ny(a|tt)? bostad|next home|new home|köper/g)].at(-1)?.[0] ?? "";
    if (/^(köpt|köpte|inköp|bought)/.test(last)) out.bought ??= a.value;
    else if (/^(sålt|sålde|sälj|sold|sell)/.test(last)) out.sold ??= a.value;
    else if (/renover|förbättr|improve/.test(last)) out.improvements ??= a.value;
    else if (/arvode|fee/.test(last)) out.costs ??= a.value;
    else if (/ny|next|new|köper/.test(last)) out.next ??= a.value;
  }
  if (out.sold === undefined && out.bought !== undefined) out.sold = all.find((a) => a.value !== out.bought)?.value;
  if (out.bought === undefined && out.sold !== undefined) out.bought = all.find((a) => a.value !== out.sold)?.value;
  return out.sold && out.bought ? (out as SaleQuestion) : undefined;
}

/** Finds what is known about a question, before anyone writes a word of an answer. */
export async function gather(c: Ctx, question: string, talk: Turn[] = []): Promise<Gathered> {
  const { shelf, t } = c;
  const q = low(question);
  const named = homesNamed(q, shelf.homes);
  const earlier = talk.at(-1)?.listingId;
  const open = shelf.homes.find((h) => h.id === (shelf.here ?? earlier));
  const said = areasNamed(q).filter((a) => !named.length || !named.every((h) => areaOf(h.municipality) === a));
  // "In the municipality" is the one the home lies in, and "which of them" is all of them.
  const its = AROUND.test(q) && !said.length ? areaOf((named[0] ?? open)?.municipality) : undefined;
  const areas = said.length ? said : EVERYWHERE.test(q) && !named.length ? AREA_KEYS : its && areaMetrics(c, its, q) ? [its] : [];
  // "How far is it to the train" is asked from where one stands, whatever else is named.
  const fromHere = !!open && (/härifrån|from here/.test(q) || (NEAR.test(q) && (STATION.test(q) || SCHOOL.test(q))));
  const about = its && areas.length ? undefined : (named[0] ?? (areas.length && !fromHere ? undefined : open));
  const bound = boundOf(question);
  if (bound && !goesOn(bound)) return { best: [answerBound(c, bound, about)], more: [], home: about, bound };
  const first: Evidence[] = bound ? [answerBound(c, bound, about)] : [];
  if (bound === "safest") {
    // The figures are public and come with place and year. They stand in the order the areas were named and not by size.
    const figures = areas.length < 6 && said.length ? (said.length > 1 ? areasSideBySide(c, said, /inbrott|burglar/.test(q) ? "inbrott" : "brott") : areaMetrics(c, said[0]!, "brott")) : undefined;
    return { best: figures ? [...first, figures] : first, more: figures ? [] : areas.slice(0, 2).flatMap((a) => areaMetrics(c, a, "brott") ?? []), bound };
  }

  const facets = facetsFor(q);
  const general = GENERAL.test(q) && !named.length;
  const kb = knowledge(c, question, 4);
  // Measured against the questions in test/ and forty that no source answers.
  const sure = kb.filter((h, i) => h.subject >= 0.35 && (h.covers >= 0.5 || h.alike >= 0.3 || (!i && h.covers >= 0.35 && h.score > 9)));
  const certain = (h: (typeof kb)[number], i: number) => h.score >= 0.6 * kb[0]!.score && h.subject >= 0.45 && (h.covers >= 0.6 || h.alike >= 0.35 || (!i && h.covers >= 0.45 && h.score > 12));
  for (const h of kb) if (!certain(h, kb.indexOf(h))) h.evidence.near = true;
  const found: Evidence[] = [];
  const more: Evidence[] = [];
  const add = (...all: (Evidence | undefined)[]) => { for (const e of all) if (e && !found.includes(e)) found.push(e); };
  const known = () => sure.slice(0, 2).map((h) => h.evidence);

  if (bound === "future") add(...first, ...["styrranta", "bolaneranta-snitt"].flatMap((id) => kb.find((h) => h.item.id === id)?.evidence ?? knowledge(c, id === "styrranta" ? "styrränta" : "genomsnittlig bolåneränta", 1).map((h) => h.evidence)).slice(0, /ränt|rate|interest/.test(q) ? 2 : 0));
  else if (EVENTS.test(q) && !about) add(...events(c, question));
  else if (REACH.test(q) && !NEAR.test(q)) add(contact(c));
  else if (SALE.test(q) && saleInput(q)) add(saleTax(c, saleInput(q)!), ...known());
  else if (named.length > 1 || (COMPARE.test(q) && !general && !areas.length && !about && (!sure.length || HOMES.test(q)))) add(homes(c, "", named.length > 1 ? named : shelf.homes));
  else if (!about && ranks(q) && !areas.length && !(sure[0] && sure[0].alike >= 0.35)) add(homes(c, q));
  else if (LIST.test(q) && !general && !(about && facets.length) && !areaTalk(q) && !(sure[0] && sure[0].alike >= 0.35)) add(homes(c, q));
  else if (about && !(general && sure.length)) {
    // One home. The narrowest thing that was asked for comes first.
    if (SHOW.test(q)) add(roomPicture(c, about, question));
    if (COST.test(q) && !/^vad är avgiften/.test(q)) add(cost(c, about, tidy(costInput(q), about.price)));
    if (CLUB.test(q) && !facets.some((x) => NARROW.has(x.id))) add(association(c, about));
    if (NEAR.test(q) && (SCHOOL.test(q) || STATION.test(q))) add(near(c, about, SCHOOL.test(q) && STATION.test(q) ? "both" : SCHOOL.test(q) ? "school" : "station"));
    const kinds = documentsAskedFor(q);
    const papers = kinds.length || !facets.length ? await searchDocuments(c, about, question) : [];
    if (kinds.length) add(...papers.slice(0, 1), ...known().slice(0, 1));
    const wanted = facets.filter((x) => !(found.some((e) => e.part?.kind === "near") && (x.id === "schools" || x.id === "transport")) && !(found.some((e) => e.part?.kind === "cost" || e.part?.kind === "association") && ["fee", "price", "status", "maintenance"].includes(x.id)) && !(found.length && x.id === "about") && !(kinds.length && papers.length));
    // Several things in one question are several facts. A wide word beside a narrow one is not one more.
    const wide = ["about-area", "about", "status", "price", "service"];
    const narrow = wanted.filter((x) => !wide.includes(x.id));
    const picked = (narrow.length ? narrow : wanted.slice(0, 1)).slice(0, 3);
    if (picked.length) {
      const e = homeFacts(c, about, picked);
      if (!e.missing || !found.length) add(e);
      if (e.missing) {
        const [paper] = papers.length ? papers : await searchDocuments(c, about, question, 1);
        if (paper) found.unshift(paper);
        else if (sure[0] && !about.locked) found.push(sure[0].evidence);
      }
    }
    if (!found.length) add(...papers.slice(0, 1), ...known());
    more.push(homeFacts(c, about, facets.length ? facets.slice(0, 3) : []), ...papers, ...(association(c, about) ? [association(c, about)!] : []));
  } else if (areas.length > 1 && areasSideBySide(c, areas, q)) {
    add(areasSideBySide(c, areas, q));
    more.push(...areas.slice(1, 3).flatMap((a) => areaMetrics(c, a, q) ?? []), ...known());
  } else if (areas.length && areaTalk(q)) {
    for (const a of areas.slice(0, 2)) {
      if (SCHOOL.test(q)) add(areaSchools(c, a, q));
      else if (!OTHER_COSTS.test(q)) add(areaMetrics(c, a, q));
      if (/\bbuss|\bbåt|färj|\btåg|kollektiv|pendla|roslagsban|kommunikation|train|\bbus\b|boat|public transport|commut/.test(q)) found.splice(0, found.length, ...knowledge(c, `${question} ${AREA_NAMES[a]}`, 3).filter((h) => h.item.topic === "transport").map((h) => h.evidence));
      if (!found.length && PLACE.test(q)) add(areaWords(c, a), ...shelf.homes.filter((h) => areaOf(h.municipality) === a).slice(0, 1).map((h) => homeFacts(c, h, facetsFor("området"))));
    }
    more.push(...known());
  } else if (COST.test(q) && amountsIn(q).length && !SALE.test(q)) add(cost(c, undefined, tidy(costInput(q))), ...known());
  else {
    if (/snitt|i genomsnitt|average/.test(q) && !sure.some((h) => h.alike >= 0.35)) add(aroundHere(c, q));
    add(...known());
    // The words fit nothing general but do name a fact that every home has.
    if (!found.length && facets.length && ABOUT_ONE.test(q) && q.split(" ").length <= 12) return { best: [whichHome(c)], more: [], which: true };
  }
  if (!found.length && kb[0] && kb[0].covers >= 0.4 && kb[0].subject >= 0.35) add(kb[0].evidence);
  // A long question thins out every match. One source far ahead of the rest is still worth showing, and is said to be the nearest.
  if (!found.length && kb[0] && kb[0].score >= 17 && kb[0].score >= 1.2 * (kb[1]?.score ?? 0)) { kb[0].evidence.near = true; add(kb[0].evidence); }
  if (about && general && facets.length && !found.some((e) => e.source.kind === "home")) more.push(homeFacts(c, about, facets.slice(0, 2)));
  more.push(...kb.filter((h) => h.covers >= 0.3).map((h) => h.evidence));
  const best = found.slice(0, 3);
  const seen = new Set(best.map((e) => e.source.ref));
  const rest = more.filter((e) => !seen.has(e.source.ref) && seen.add(e.source.ref)).slice(0, 5);
  if (best.length) return { best, more: rest, home: about, bound };
  const say = t("Det hittar jag ingen källa för, så jag gissar inte. Skicka gärna frågan till Adam.", "I find no source for that, so I will not guess. You are welcome to send the question to Adam.");
  // What lies closest is offered as questions to choose from, never as an answer to what was asked.
  const close = kb.filter((h) => h.covers >= 0.2 || h.alike >= 0.12).slice(0, 3).map((h) => asQuestion(h.item, shelf.locale));
  const lost: Evidence = {
    source: { kind: "agent", title: t("Ingen källa", "No source"), ref: "none" }, text: say, say, missing: true, next: { do: "ask-adam", ...(about ? { listingId: about.id } : {}) },
    ...(close.length ? { detail: t("Det här kan jag svara på som liknar din fråga:", "These are questions like yours that I can answer:"), part: { kind: "topics" as const, questions: close } } : {}),
  };
  return { best: [lost], more: rest, home: about, lost: true };
}
/** The first way of asking that is a whole question. */
const asQuestion = (e: Entry, locale: Locale) => e.questions[locale].find((x) => /^\p{Lu}.*\?$/u.test(x)) ?? e.title[locale];
const areaTalk = (q: string) => !LIST.test(q) || /pris|kosta|dyr|brott|skol|invånare|skatt|trygg|buss|tåg|båt|price|crime|school|tax/.test(q);
/** A share typed as down payment becomes kronor when the price is known. */
function tidy(i: CostInput, price?: number): CostInput {
  if (i.down !== undefined && i.down < 0) { const p = i.price ?? price; return { ...i, down: p ? (p * -i.down) / 100 : undefined }; }
  return i;
}
function whichHome(c: Ctx): Evidence {
  const say = c.t(`Vilken bostad menar du? Just nu finns ${c.and(c.shelf.homes.map((h) => h.address))}.`, `Which home do you mean? Right now there are ${c.and(c.shelf.homes.map((h) => h.address))}.`);
  return { source: { kind: "home", title: c.t("Bostäderna i portalen", "The homes in the portal"), ref: "homes" }, text: say, say, part: { kind: "homes", slugs: c.shelf.homes.map((h) => h.slug) } };
}
export { figuresIn };
