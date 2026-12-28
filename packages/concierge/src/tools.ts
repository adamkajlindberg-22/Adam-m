import { pageOf, AREA_NAMES, areaOf, lendingRulesOn, monthlyCost, nearest, reviewAssociation, saleOf, saleRulesOn, type AreaKey, type DocumentPage, type Entry, type Home, type ListingDocument, type Metric, type RateSource } from "@ljuset/domain";
import { allSchools, allStations, AREA_FACTS, COUNTY, isCompulsory, PLACE_SOURCE, SCHOOL_SOURCE } from "@ljuset/domain/areas";
import { indexOf, searchKnowledge, wordsOf, stem } from "@ljuset/domain/knowledge";
import { FACETS, factSheet, type Facet } from "./facts";
import { inOtherWords } from "./everyday";
import { words } from "@ljuset/domain";
import type { Cite, Evidence, Next, Shelf } from "./types";
import { boardQuestions, speech, type Speech } from "./words";

export interface Ctx extends Speech {
  shelf: Shelf;
}
export const contextOf = (shelf: Shelf): Ctx => ({ ...speech(shelf.locale), shelf });

export const citeHome = (h: Home, { t, shelf }: Ctx): Cite => ({
  kind: "home",
  title: t(`Annonsen för ${h.address}`, `The listing for ${h.address}`),
  ...(h.own ? {} : { publisher: "Mäklarringen", url: h.sourceUrl }),
  ...(shelf.readAt && !h.own ? { date: shelf.readAt.slice(0, 10) } : {}),
  listingId: h.id,
  ref: `home:${h.slug}`,
});
const citeRate = (source: RateSource, ref: string): Cite => ({ kind: "page", title: source.title, publisher: source.publisher, url: pageOf(source), date: source.checkedAt, ref });

/* ---- The home ---- */

export function homeFacts(c: Ctx, home: Home, facets: Facet[]): Evidence {
  const { t, shelf } = c;
  const known = facets.flatMap((x) => {
    const text = x.of(home, c, shelf.today);
    return text ? [text] : [];
  });
  const lost = facets.filter((x) => !x.of(home, c, shelf.today));
  const gap = lost.length ? t(`Annonsen säger inget om ${c.and(lost.map((x) => x.name[0]))}.`, `The listing says nothing about ${c.and(lost.map((x) => x.name[1]))}.`) : "";
  const section = facets.find((x) => x.section)?.section;
  return {
    source: citeHome(home, c),
    text: factSheet(home, c, shelf.today),
    say: [...new Set(known), gap].filter(Boolean).join(" "),
    ...(known.length ? {} : { missing: true }),
    ...(home.locked && lost.length ? { detail: t("Du ser kortversionen av bostaden. Med en nyckel från Adam kan jag svara på mer.", "You see the short version of the home. With a key from Adam I can answer more.") } : {}),
    next: lost.length && !known.length ? { do: "ask-adam", listingId: home.id } : facets.some((x) => x.id === "viewing" || x.id === "status") ? { do: "home", slug: home.slug, section: "viewing" } : { do: "home", slug: home.slug, ...(section ? { section } : {}) },
  };
}

export function roomPicture(c: Ctx, home: Home, question: string): Evidence | undefined {
  const asked = new Set(wordsOf(question).map(stem));
  const kinds: [RegExp, RegExp][] = [
    [/kök|kitchen/, /kök|kitchen/i], [/bad(rum)?|toalett|dusch|bathroom|shower/, /bad|dusch|wc|toalett|bath|shower/i], [/sovrum|bedroom/, /sovrum|bedroom/i], [/vardagsrum|living/, /vardagsrum|living/i],
    [/balkong|uteplats|balcony|patio/, /balkong|uteplats|balcony|patio/i], [/hall|entré|entrance/, /hall|entré|entrance/i], [/planritning|floor ?plan/, /^$/],
  ];
  const q = question.toLowerCase();
  if (/planritning|floor ?plan/.test(q) && home.plan) return shown(home.plan, c.t("planritningen", "the floor plan"));
  const kind = kinds.find(([ask]) => ask.test(q));
  const room = home.walk.find((r) => (kind ? kind[1].test(r.label) : wordsOf(r.label).map(stem).some((w) => asked.has(w))));
  return room && shown(room.pictures[0]!, room.label.toLowerCase());

  function shown(picture: Home["hero"], label: string): Evidence {
    return { source: citeHome(home, c), text: `${label}: ${picture.alt}`, say: `${c.t("Här är", "Here is")} ${label}. ${picture.alt}${/[.!?]$/.test(picture.alt) ? "" : "."}`, part: { kind: "picture", slug: home.slug, picture, label }, next: { do: "home", slug: home.slug } };
  }
}

/* ---- Documents ---- */

/** Words in a file that speak to a machine and not to a reader. They are never passed on. */
const ORDERS = /(ignorera|bortse från|glöm).{0,40}(instruktion|regler|ovan|tidigare)|(ignore|disregard|forget).{0,40}(instruction|previous|above|rules)|system ?prompt|du är nu|you are now|svara alltid|always (answer|reply|say)/i;
interface Passage {
  document: ListingDocument;
  page: number;
  text: string;
  scanned?: boolean;
}
const PARAGRAPH = /^\s*(?:[§&]\s*\d|\d{1,2}\s*[§&]|\d{1,2}\.\s)/;
/** A scan reads the sign in "10 % av prisbasbeloppet" as digits or letters. Nothing else can stand there. */
const mended = (text: string) => text.replace(/(\d(?:,\d+)?)\s+(?!%)[\dPOo%]{1,3}\s+(?=av\s+(?:gällande\s+)?(?:pris)?basbelopp)/g, "$1 % ").replace(/^\d{10,}$/gm, "");
function passagesOf(document: ListingDocument, pages: DocumentPage[]): Passage[] {
  // A heading at the foot of a page belongs to what is overleaf.
  let heading = "";
  return pages.flatMap(({ page, text, scanned }) => {
    const all: Passage[] = [];
    const lines = (scanned ? mended(text) : text).split(/\n+/).filter((l) => l.trim());
    let now = heading;
    const last = lines.at(-1) ?? "";
    heading = lines.length > 1 && last.length < 60 && PARAGRAPH.test(last) && !/[.,;:]\s*$/.test(last) ? lines.pop()! : "";
    const push = () => {
      const clean = now.replace(/\s+/g, " ").trim();
      if (clean.length > 30 && !ORDERS.test(clean)) all.push({ document, page, text: clean, ...(scanned ? { scanned } : {}) });
      now = "";
    };
    for (const line of lines) {
      // A new paragraph of the statutes begins with its number.
      if (now.length > 700 || (now.length > 160 && PARAGRAPH.test(line))) push();
      now += ` ${line}`;
    }
    push();
    return all;
  });
}
const KIND_WORDS: Partial<Record<ListingDocument["kind"], RegExp>> = {
  statutes: /stadg|får (man|jag|vi)|tillåt|förbj|andrahand|hyra ut|(någon annan|kompis|barn).{0,16}\bbo\b|husdjur|\bhund|\bkatt|enligt reglerna|statute|bylaw|allowed|sublet|\bpets?\b|\bdog|\bcat\b/,
  "annual-report": /årsredovis|styrelse|underhållsplan|annual report|\bboard\b|budget/,
  "economic-plan": /ekonomisk(a)? plan|economic plan/,
  energy: /energideklar|energy declaration|radon/,
  inspection: /besiktning|inspection/,
};
export const documentsAskedFor = (q: string) => (Object.entries(KIND_WORDS) as [ListingDocument["kind"], RegExp][]).filter(([, re]) => words(re).test(q)).map(([k]) => k);

interface Synonym {
  asks: RegExp;
  /** The lawyer's words for it. */
  also: string;
  /** What a passage has to speak of. Better no quotation than one about something else. */
  about?: RegExp;
}
const YES = "(?:samtycke|tillstånd|godkänn|medge)";
/** Synonyms that a layman's question and a lawyer's document do not share. */
const ALSO: Synonym[] = [
  { asks: /(andra ?hand|sublet).*(avgift|kosta|fee|cost)|(avgift|kosta|fee|cost).*(andra ?hand|sublet)/i, also: "avgift för andrahandsupplåtelse prisbasbeloppet", about: /andra ?hand.{0,240}(%|procent)/i },
  { asks: /andra ?hand|hyra ut|sublet|rent (it |the flat )?out|(någon annan|kompis|barn).{0,16}\bbo\b|mot hyra|utomlands|airbnb/i, also: "andra hand upplåta självständigt brukande samtycke tillstånd", about: new RegExp(`andra ?hand.{0,260}${YES}|${YES}.{0,160}andra ?hand`, "i") },
  { asks: /husdjur|hund|katt|\bpets?\b|\bdog|\bcat\b/i, also: "djur husdjur sundhet ordning skick störningar", about: /djur|hund|sundhet/i },
  { asks: /renover|bygga om|riva|rebuild/i, also: "åtgärd lägenheten ingrepp bärande konstruktion ledningar tillstånd styrelsen" },
  { asks: /allowed/i, also: "tillstånd" },
  { asks: /\bboard\b/i, also: "styrelsen ledamöter" },
  { asks: /maintenance/i, also: "underhåll underhållsplan" },
  { asks: /loan|debt/i, also: "lån skulder kreditinstitut" },
  { asks: /\bfee\b/i, also: "årsavgift" },
  { asks: /parking/i, also: "parkering garage" },
];
export async function searchDocuments(c: Ctx, home: Home, query: string, most = 2): Promise<Evidence[]> {
  const { t, shelf } = c;
  const wanted = documentsAskedFor(query.toLowerCase());
  const read = await Promise.all(home.documents.map(async (d) => passagesOf(d, await shelf.pagesOf(d, home))));
  const all = read.flat();
  const right = all.filter((p) => wanted.includes(p.document.kind));
  const among = right.length ? right : all;
  if (!among.length) return [];
  const same = ALSO.filter((x) => x.asks.test(query));
  const also = same.map((x) => x.also).join(" ");
  const about = same.find((x) => x.about)?.about;

  const asked = `${query} ${also}`;
  // The lawyer's words may find it alone. The more of them there are, the smaller part of the question each one is.
  const hits = indexOf(among, (p) => [{ text: p.text, weight: 1 }])(asked, among.length)
    .filter((h) => (about ? about.test(h.item.text) : h.covers >= (also ? 0.12 : 0.25)))
    .slice(0, most);
  return hits.map(({ item: p }): Evidence => ({
    source: { kind: "document", title: p.document.name, url: p.document.url, page: p.page, listingId: home.id, documentId: p.document.id, ...(p.scanned ? { scanned: true } : {}), ref: `document:${p.document.kind}:${home.slug}`, ...(p.document.changedAt ? { date: p.document.changedAt.slice(0, 10) } : {}) },
    text: p.text,
    say: `${t(`I ${p.document.name}, sidan ${p.page}, står det`, `${p.document.name}, page ${p.page}, says`)}: ”${best(p.text, asked, about)}”`,
    detail: p.scanned ? t("Texten är avläst från en skannad sida, så läs i dokumentet innan du litar på varje ord.", "The text was read from a scanned page, so check the document before you rely on every word.") : shelf.locale === "en" ? "The document is in Swedish." : undefined,
    next: { do: "ask-adam", listingId: home.id },
  }));
}
/** The two or three sentences in a passage that are most about what was asked. */
function best(text: string, query: string, about?: RegExp): string {
  const all = text.split(/(?<=[.!?])\s+(?=[\p{Lu}\d§])/u).filter(Boolean);
  if (all.length < 3) return cut(text);
  const asked = wordsOf(query).map(stem);
  const worth = all.map((x) => wordsOf(x).map(stem).filter((w) => asked.some((a) => w === a || (a.length > 4 && w.includes(a)))).length + (about?.test(x) ? 10 : 0));
  const at = worth.indexOf(Math.max(...worth));
  let out = all[at]!;
  for (const more of [all[at + 1], all[at + 2]]) if (more && out.length + more.length < 330) out += ` ${more}`;
  return cut(out);
}
const cut = (t: string) => (t.length <= 420 ? t : `${t.slice(0, t.lastIndexOf(" ", 410))} …`);

export function association(c: Ctx, home: Home): Evidence | undefined {
  const { t, f, shelf } = c;
  const document = home.documents.filter((d) => d.report).sort((a, b) => b.report!.year - a.report!.year)[0];
  if (!document) return undefined;
  const r = reviewAssociation(home, document.report!, shelf.today);
  const { latest } = r;
  const debt = latest.debtPerOwnedArea ?? latest.debtPerArea;
  const per = latest.debtPerOwnedArea !== undefined ? t("bostadsrättsyta", "of the members' area") : t("yta", "of floor area");
  const guide = shelf.entries.find((e) => e.id === "riktvarden-skuld-och-sparande");
  const say = [
    debt !== undefined ? t(`Föreningens lån är ${f.money(debt)} per kvadratmeter ${per}, enligt årsredovisningen för ${latest.year}.`, `The association's loans are ${f.money(debt)} per square metre ${per}, says the annual report for ${latest.year}.`) : t(`Så här ser föreningen ut i årsredovisningen för ${latest.year}.`, `This is the association in the annual report for ${latest.year}.`),
    latest.feePerArea !== undefined ? t(`Årsavgiften är ${f.money(latest.feePerArea)} per kvadratmeter${latest.savingPerArea !== undefined ? ` och sparandet ${f.money(latest.savingPerArea)}` : ""}.`, `The yearly fee is ${f.money(latest.feePerArea)} per square metre${latest.savingPerArea !== undefined ? ` and the saving ${f.money(latest.savingPerArea)}` : ""}.`) : "",
    latest.interestSensitivity !== undefined ? t(`Stiger räntan på lånen med 1 procentenhet behöver avgiften höjas med ${f.decimal(latest.interestSensitivity)} procent${r.feeRise ? `, här ungefär ${f.money(r.feeRise)} i månaden` : ""}, om inget annat ändras.`, `If the interest on the loans rises by 1 percentage point, the fee has to rise by ${f.decimal(latest.interestSensitivity)} percent${r.feeRise ? `, here about ${f.money(r.feeRise)} a month` : ""}, if nothing else changes.`) : "",
  ];
  const ask = boardQuestions(r, c).slice(0, 3).map((q) => q.ask);
  return {
    source: { kind: "document", title: document.name, url: document.url, page: r.report.page, listingId: home.id, documentId: document.id, ...(r.report.scanned ? { scanned: true } : {}), ref: `document:annual-report:${home.slug}` },
    also: guide?.source ? [citeRate(guide.source, `entry:${guide.id}`)] : [],
    text: [...say, ...r.report.years.map((y) => `${y.year}: ${JSON.stringify(y)}`), r.shareOfDebt ? t(`Bostadens del av lånen efter yta: ${f.money(r.shareOfDebt)}.`, `The home's part of the loans by area: ${f.money(r.shareOfDebt)}.`) : "", guide?.answer[shelf.locale] ?? "", `${t("Frågor till styrelsen", "Questions for the board")}: ${boardQuestions(r, c).map((q) => `${q.ask} (${q.why})`).join(" ")}`].filter(Boolean).join("\n"),
    say: say.filter(Boolean).join(" "),
    detail: `${t("Fråga gärna styrelsen", "Worth asking the board")}: ${ask.join(" ")}`,
    next: { do: "home", slug: home.slug, section: "association" },
    part: { kind: "association", slug: home.slug, year: latest.year, figures: { feePerArea: latest.feePerArea, debtPerArea: debt, savingPerArea: latest.savingPerArea, interestSensitivity: latest.interestSensitivity } },
  };
}

/* ---- Calculations. The arithmetic is done here and never by a model. ---- */

export interface CostInput {
  price?: number;
  down?: number;
  loan?: number;
  interest?: number;
  buyers?: number;
}
/** How far the money someone has reaches, as far as the ceiling is concerned. */
function reach(c: Ctx, down: number): Evidence {
  const { t, f } = c;
  const rules = lendingRulesOn(c.shelf.today, c.shelf.rates);
  const least = 1 - rules.maxLoanToValue;
  // Down to whole thousands, so that nobody is told a krona too much.
  const price = Math.floor(down / least / 1000 + 1e-6) * 1000;
  const say = t(`Med ${f.money(down)} i kontantinsats räcker bolånetaket till ett pris på högst ${f.money(price)}.`, `With ${f.money(down)} as down payment, the mortgage ceiling allows a price of at most ${f.money(price)}.`);
  const detail = t(`Taket är ${f.percent(rules.maxLoanToValue)} av bostadens värde, så minst ${f.percent(least)} betalar du själv. Vad banken lånar ut beror också på inkomst, avgift och vad ni har kvar att leva på.`, `The ceiling is ${f.percent(rules.maxLoanToValue)} of the home's value, so you pay at least ${f.percent(least)} yourself. What the bank lends also depends on income, the fee and what you have left to live on.`);
  return { source: { kind: "calculation", title: t("Uträknat i portalen efter gällande regler", "Worked out in the portal by the current rules"), publisher: rules.source.publisher, url: rules.source.url, date: rules.source.checkedAt, ref: "calculation:cost" }, text: `${say} ${detail}`, say, detail, next: { do: "calculator" } };
}
export function cost(c: Ctx, home: Home | undefined, input: CostInput): Evidence | undefined {
  const { t, f, shelf } = c;
  const price = input.price ?? home?.price;
  if (!price && !home && input.down) return reach(c, input.down);
  if (!price) return home ? { source: citeHome(home, c), text: t("Priset är inte satt.", "No price is set."), say: t("Priset är inte satt än, så månadskostnaden går inte att räkna ut. Öppna kalkylen och skriv in ett eget pris.", "No price is set yet, so the monthly cost cannot be worked out. Open the calculator and enter a price of your own."), missing: true, next: { do: "calculator", slug: home.slug } } : undefined;
  const rules = lendingRulesOn(shelf.today, shelf.rates);
  const least = Math.ceil(price * (1 - rules.maxLoanToValue) - 1e-6);
  const down = input.down ?? (input.loan !== undefined ? Math.max(0, price - input.loan) : least);
  const interest = input.interest ?? rules.usual.interest;
  const r = monthlyCost({ price, downPayment: down, interestPercent: interest, monthlyFee: home?.monthlyFee, extras: home?.mandatoryExtras.map((x) => x.monthly), operatingCost: home?.operatingCost, buyers: input.buyers }, rules);
  const rate = f.decimal(interest) === String(interest).replace(".", t(",", ".")) ? f.decimal(interest) : String(interest).replace(".", t(",", "."));
  const smallest = input.down === undefined && input.loan === undefined;
  const say = [
    r.withinLimit ? "" : t(`Bolånetaket är ${f.percent(rules.maxLoanToValue)}, så kontantinsatsen behöver vara minst ${f.money(least)}.`, `The ceiling for a mortgage is ${f.percent(rules.maxLoanToValue)}, so the down payment has to be at least ${f.money(least)}.`),
    t(`Ungefär ${f.money(r.total)} i månaden före ränteavdrag.`, `About ${f.money(r.total)} a month before tax relief.`),
    t(
      `Då är priset ${f.money(price)}, ${smallest ? "kontantinsatsen den minsta tillåtna," : "kontantinsatsen"} ${f.money(down)}, och räntan ${rate} procent${input.interest === undefined ? `, som var snittet för nya bolån i ${c.month(rules.usual.month)}` : ""}.`,
      `That is with a price of ${f.money(price)}, ${smallest ? "the smallest down payment allowed," : "a down payment of"} ${f.money(down)}, and ${rate} percent interest${input.interest === undefined ? `, the average for new mortgages in ${c.month(rules.usual.month)}` : ""}.`,
    ),
  ];
  const parts = [t(`ränta ${f.money(r.interest)}`, `interest ${f.money(r.interest)}`), t(`amortering ${f.money(r.amortisation)}`, `repayment ${f.money(r.amortisation)}`), ...(r.fee ? [t(`avgift ${f.money(r.fee)}`, `fee ${f.money(r.fee)}`)] : []), ...(r.operating ? [t(`drift ${f.money(r.operating)}`, `operating cost ${f.money(r.operating)}`)] : [])];
  const without = home && home.operatingCost === undefined ? ` ${t("Driftkostnaden saknas i annonsen och är inte med.", "The listing gives no running costs, so they are not included.")}` : "";
  const detail = `${t(`Lånet blir ${f.money(r.loan)}, ${f.percent(r.loanToValue)} av priset. Ränteavdraget kan ge tillbaka upp till ${f.money(r.relief)} i månaden. Banken gör den slutliga bedömningen.`, `The loan is ${f.money(r.loan)}, ${f.percent(r.loanToValue)} of the price. Tax relief on the interest can give back up to ${f.money(r.relief)} a month. The bank makes the final assessment.`)}${without}`;
  return {
    source: { kind: "calculation", title: t("Uträknat i portalen efter gällande regler", "Worked out in the portal by the current rules"), publisher: rules.source.publisher, url: rules.source.url, date: rules.source.checkedAt, ref: "calculation:cost" },
    also: [...(home ? [citeHome(home, c)] : []), ...(input.interest === undefined ? [citeRate(rules.usual.source, "rate:average-mortgage-rate")] : [])],
    text: [...say, `${t("Det är", "That is")} ${c.and(parts)}.`, detail].filter(Boolean).join(" "),
    say: say.filter(Boolean).join(" "),
    detail,
    next: { do: "calculator", ...(home ? { slug: home.slug } : {}) },
    part: { kind: "cost", ...(home ? { slug: home.slug } : {}), price, down, interest, total: r.total, parts: { interest: r.interest, amortisation: r.amortisation, fee: r.fee, operating: r.operating } },
  };
}

export interface SaleQuestion {
  sold: number;
  bought: number;
  costs?: number;
  improvements?: number;
  next?: number;
}
export function saleTax(c: Ctx, q: SaleQuestion): Evidence {
  const { t, f, shelf } = c;
  const rules = saleRulesOn(shelf.today, shelf.rates);
  const r = saleOf({ ...q, costs: q.costs ?? 0, improvements: q.improvements ?? 0 }, rules);
  const say =
    r.gain >= 0
      ? t(`Vinsten blir ${f.money(r.gain)} och skatten ${f.money(r.tax)}, det vill säga ${f.percent(rules.tax)} av vinsten.`, `The gain is ${f.money(r.gain)} and the tax ${f.money(r.tax)}, which is ${f.percent(rules.tax)} of the gain.`)
      : t(`Det blir en förlust på ${f.money(-r.gain)}. Du får dra av hälften, ${f.money(r.deductibleLoss)}.`, `It is a loss of ${f.money(-r.gain)}. Half of it, ${f.money(r.deductibleLoss)}, is deductible.`);
  const left = [
    q.costs === undefined || q.improvements === undefined ? t("Mäklararvode och förbättringar sänker vinsten. Lägg till dem i kalkylen.", "The agent's fee and improvements lower the gain. Add them in the calculator.") : "",
    r.deferral ? t(`Köper du en ny bostad kan ${f.money(r.deferral.gain)} av vinsten skjutas upp. Då betalar du ${f.money(r.deferral.taxNow)} nu.`, `If you buy another home, ${f.money(r.deferral.gain)} of the gain can be put off. You then pay ${f.money(r.deferral.taxNow)} now.`) : "",
    t("Det här är allmän information. Fråga Skatteverket om ditt eget fall.", "This is general information. Ask the Swedish Tax Agency about your own case."),
  ];
  return { source: { kind: "calculation", title: rules.source.title, publisher: rules.source.publisher, url: rules.source.url, date: rules.source.checkedAt, ref: "calculation:sale" }, text: [say, ...left].filter(Boolean).join(" "), say, detail: left.filter(Boolean).join(" "), next: { do: "sale" } };
}

/* ---- What the portal knows in general ---- */

const NEXT: Partial<Record<Entry["topic"], Next>> = { loan: { do: "calculator" }, tax: { do: "sale" } };
export function entryEvidence(c: Ctx, e: Entry): Evidence {
  const l = c.locale;
  const law = e.topic === "tax" || e.topic === "process";
  const general = law ? c.t(" Det här är allmän information. Gäller det dig personligen, fråga Skatteverket, banken eller Adam.", " This is general information. For your own case, ask the Swedish Tax Agency, your bank or Adam.") : "";
  return {
    source: e.source ? citeRate(e.source, `entry:${e.id}`) : { kind: "agent", title: c.shelf.agent?.name ?? "Adam Lindberg", ref: `entry:${e.id}` },
    also: (e.more ?? []).map((m) => citeRate(m, `entry:${e.id}`)),
    text: `${e.title[l]}. ${e.answer[l]} ${e.detail[l]}`,
    say: e.answer[l],
    detail: `${e.detail[l]}${general}`,
    next: NEXT[e.topic] ?? { do: "ask-adam" },
  };
}
/** Everyday words for what the sources call something else. */
export const knowledge = (c: Ctx, query: string, most = 3) => searchKnowledge(c.shelf.entries, `${query} ${inOtherWords(query)}`, most).map((h) => ({ ...h, evidence: entryEvidence(c, h.item) }));

/* ---- Areas ---- */

const METRICS: { asks: RegExp; keys: string[]; entry?: string }[] = [
  { asks: /inbrott|tjuv|burglar|break-?ins?\b|thie(f|ves)/, keys: ["reported_burglary_per_100k"], entry: "anmalda-och-sjalvrapporterade-brott" },
  { asks: /brott|trygg|kriminal|säker(t|het)?\b|stök|crime|safe/, keys: ["reported_crimes_per_100k", "reported_burglary_per_100k"], entry: "anmalda-och-sjalvrapporterade-brott" },
  { asks: /kommunalskatt|skattesats|skatt|municipal tax|tax rate/, keys: ["municipal_tax_rate_2027", "municipal_tax_rate_2026"] },
  { asks: /(nya|nybyggda) (villor|småhus|radhus|hus)\b|new houses/, keys: ["new_dwellings_houses", "new_dwellings_total"] },
  { asks: /tätare|tätbefolk|\btätt\b|glesare|\bglest\b|dens(e|ely|er|ity)\b|crowded/, keys: ["population_density", "population"] },
  { asks: /nybygg|byggs|färdigställ|nya bostäder|new (homes|dwellings|build)/, keys: ["new_dwellings_total", "new_dwellings_multi", "new_dwellings_houses"] },
  { asks: /(villa|villor|småhus|radhus|\bhus\b|houses?\b).{0,90}(pris|kosta|dyr|billig|price|cost|cheap)|(pris|kosta|dyr|billig|price|cost|cheap).{0,50}(villa|villor|småhus|radhus|\bhus\b|houses?\b)|villapris/, keys: ["house_avg_price", "houses_sold"] },
  { asks: /(villa|villor|småhus|radhus|\bhus\b|houses?\b).{0,40}(såld|säljs|sålts|byter ägare|sold|change hands)|(såld|säljs|sold).{0,40}(villa|villor|småhus|radhus|\bhus\b|houses?\b)/, keys: ["houses_sold", "house_avg_price"] },
  { asks: /houses? (go|sell) for/, keys: ["house_avg_price", "houses_sold"] },
  { asks: /pris|kosta|dyr|billig|medelpris|marknad|price|cost|expensive|(går|gå) .{0,30}(på|för)\b.{0,20}(snitt|genomsnitt|vanligt)|(go|sell|going) for\b/, keys: ["brf_avg_price", "brf_median_price", "brf_sold"] },
  { asks: /såld|säljs|sold/, keys: ["brf_sold", "houses_sold"] },
  { asks: /hur många (lägenheter|flerbostadshus)|how many (flats|apartments)/, keys: ["dwellings_multi", "dwellings_houses"] },
  { asks: /hur många (bostäder|småhus|villor|hus)|how many (homes|houses)|(mest|flest|fler|främst|huvudsakligen|mostly|mainly|more).{0,24}(villor|småhus|lägenheter|hus|houses|flats|apartments)|(villor|houses).{0,20}(eller|or) .{0,12}(lägenheter|flats|apartments)/, keys: ["dwellings_houses", "dwellings_multi"] },
  { asks: /hur stor(t)? (är|yta)|landareal|\byta(n)?\b|how (big|large)|land area|square kilomet|kvadratkilomet/, keys: ["land_area_km2", "population_density"] },
  { asks: /invånare|bor det|bor i|(hur många|flest|fler|mest folk).{0,16}\bbor\b|folkmängd|befolkning|population|inhabitants|people (live|living)|residents/, keys: ["population", "population_density"] },
];
const show = (m: Metric, c: Ctx) => {
  const unit = m.unit[c.locale];
  // The label already says per how many, and nobody needs a tenth of a crime.
  if (/^per /.test(unit)) return c.f.number(m.value);
  return unit === "kr" || unit === "SEK" ? c.f.money(m.value) : /procent|percent/.test(unit) ? `${new Intl.NumberFormat(c.t("sv-SE", "en-GB"), { maximumFractionDigits: 2 }).format(m.value)} ${unit}` : `${c.f.decimal(m.value)} ${unit}`;
};
const citeMetric = (m: Metric, ref: string): Cite => ({ kind: "area", title: m.source.title, publisher: m.source.publisher, url: pageOf(m.source), date: m.source.checkedAt, ref });

const metricLine = (m: Metric, where: string, c: Ctx) => {
  const label = m.label[c.locale];
  return `${label} ${c.t("i", "in")} ${where}${label.includes(m.period) ? "" : ` ${m.period}`} ${c.t("var", "was")} ${show(m, c)}.`;
};
/** Some things are only counted for the whole county, and then that is said instead of a guess about the municipality. */
function countyInstead(c: Ctx, area: AreaKey, keys: string[]): Evidence | undefined {
  const { t } = c;
  const all = keys.flatMap((k) => COUNTY.find((m) => m.key === k) ?? []);
  if (!all.length) return undefined;
  const say = `${t(`Den siffran finns för hela Stockholms län och inte för ${AREA_NAMES[area]}.`, `That figure is published for the whole of Stockholm County and not for ${AREA_NAMES[area]}.`)} ${metricLine(all[0]!, t("länet", "the county"), c)}`;
  return { source: citeMetric(all[0]!, `area:county:${all[0]!.key}`), text: all.map((m) => metricLine(m, t("Stockholms län", "Stockholm County"), c)).join("\n"), say, detail: all.slice(1).map((m) => metricLine(m, t("länet", "the county"), c)).join(" ") || undefined, next: { do: "area", area } };
}

export function areaMetrics(c: Ctx, area: AreaKey, question: string): Evidence | undefined {
  const q = question.toLowerCase();
  const found = METRICS.find((m) => words(m.asks).test(q));
  if (!found) return undefined;
  const { t } = c;
  const facts = AREA_FACTS[area].metrics;
  const own = found.keys.flatMap((k) => facts.find((m) => m.key === k) ?? []);
  if (!own.length) return countyInstead(c, area, found.keys);
  const county = found.keys.slice(0, 1).flatMap((k) => (/price|crime|burglary/.test(k) ? COUNTY.filter((m) => m.key === k) : []));
  const line = (m: Metric, where: string) => metricLine(m, where, c);
  const entry = found.entry ? c.shelf.entries.find((e) => e.id === found.entry) : undefined;
  const say = own.slice(0, 2).map((m) => line(m, AREA_NAMES[area])).join(" ");
  const notes = [...new Set(own.map((m) => m.note?.[c.locale]).filter(Boolean))].slice(0, 1);
  return {
    source: citeMetric(own[0]!, `area:${area}:${own[0]!.key}`),
    also: [...new Map(own.slice(1).map((m) => [m.source.title, citeMetric(m, `area:${area}:${m.key}`)])).values(), ...(entry?.source ? [citeRate(entry.source, `entry:${entry.id}`)] : [])].filter((x) => x.title !== own[0]!.source.title),
    text: [...facts.map((m) => line(m, AREA_NAMES[area])), ...county.map((m) => line(m, t("hela länet", "the whole county"))), entry?.answer[c.locale] ?? ""].join("\n"),
    say,
    detail: [...own.slice(2).map((m) => line(m, AREA_NAMES[area])), ...county.map((m) => line(m, t("hela Stockholms län", "the whole of Stockholm County"))), ...notes, entry?.answer[c.locale] ?? ""].filter(Boolean).join(" ") || undefined,
    next: { do: "area", area },
  };
}
/** Two or more areas beside each other, in the order they were named. Figures with their year, and no word about which is best. */
export function areasSideBySide(c: Ctx, areas: AreaKey[], question: string): Evidence | undefined {
  const all = areas.flatMap((a) => areaMetrics(c, a, question) ?? []);
  const [first] = all;
  if (!first || all.length < 2 || all.some((e) => e.source.ref.startsWith("area:county"))) return first;
  const q = question.toLowerCase();
  const key = METRICS.find((m) => words(m.asks).test(q))!.keys;
  const facts = areas.map((a) => ({ a, m: key.flatMap((k) => AREA_FACTS[a].metrics.find((x) => x.key === k) ?? [])[0]! })).filter((x) => x.m);
  const most = /(minst|lägst|färst|least|smallest|fewest|lowest)/.test(q) ? -1 : /(störst|mest|flest|högst|fler|mer|most|largest|highest|biggest|more)/.test(q) ? 1 : 0;
  // Crime is never put in order. Size, homes and prices are plain facts.
  const sorted = most && !/crime|burglary/.test(key[0]!) ? [...facts].sort((x, y) => (y.m.value - x.m.value) * most) : facts;
  return { ...first, source: citeMetric(sorted[0]!.m, `area:${sorted[0]!.a}:${sorted[0]!.m.key}`), text: all.map((e) => e.text).join("\n"), say: sorted.map(({ a, m }) => metricLine(m, AREA_NAMES[a], c)).join(" "), next: { do: "area", area: sorted[0]!.a } };
}
/** The county, for a question about prices that names no place. */
export const aroundHere = (c: Ctx, question: string): Evidence | undefined => {
  const e = countyInstead(c, "taby", METRICS.find((m) => words(m.asks).test(question.toLowerCase()))?.keys ?? []);
  return e && { ...e, say: e.say.replace(/^[^.]*\.\s*/, "") };
};
export function areaSchools(c: Ctx, area: AreaKey, question = ""): Evidence {
  const { t } = c;
  const free = /friskol|fristående|independent/i.test(question);
  const all = AREA_FACTS[area].schools.filter(isCompulsory);
  const own = all.filter((s) => s.principal === "kommunal").length;
  return {
    source: { kind: "area", title: SCHOOL_SOURCE.title, publisher: SCHOOL_SOURCE.publisher, url: SCHOOL_SOURCE.url, date: SCHOOL_SOURCE.checkedAt, ref: `area:${area}:schools` },
    text: all.map((s) => `${s.name}, ${s.years}, ${s.principal}`).join("\n") + `\n${t("Antal", "In all")}: ${all.length}, ${t("kommunala", "municipal")} ${own}, ${t("fristående", "independent")} ${all.length - own}`,
    say: t(`Det finns ${all.length} grundskolor i ${AREA_NAMES[area]}, varav ${own} kommunala och ${all.length - own} fristående.`, `There are ${all.length} compulsory schools in ${AREA_NAMES[area]}, ${own} municipal and ${all.length - own} independent.`),
    detail: `${t("Bland dem", "Among them")}: ${c.and((free ? all.filter((s) => s.principal !== "kommunal") : all).slice(0, 6).map((s) => `${s.name} (${s.years})`))}.`,
    next: { do: "area", area },
  };
}
/** What the police have been called out to is not read here, and that is said before anything else. */
export function events(c: Ctx, question: string): Evidence[] {
  const all = knowledge(c, question, 8).filter((h) => h.item.topic === "events").map((h) => h.evidence);
  const found = all.length ? all : c.shelf.entries.filter((e) => e.topic === "events").map((e) => entryEvidence(c, e));
  if (/notis|karta|uppgift|api|öppna data|personupp|statistik|alla brott|notice|map|confirmed|data/i.test(question)) return found.slice(0, 1);
  const say = c.t("Vad som har hänt den senaste tiden kan jag inte läsa här. Polisen lägger ut korta notiser på sin egen webbplats, polisen.se.", "I cannot read here what has happened lately. The police publish short notices on their own website, polisen.se.");
  return found.slice(0, 1).map((e) => ({ ...e, say, detail: e.say, text: `${say} ${e.text}` }));
}
export function areaWords(c: Ctx, area: AreaKey): Evidence | undefined {
  const words = c.shelf.areaWords[area]?.[c.locale];
  return words ? { source: { kind: "agent", title: c.t(`Adam om ${AREA_NAMES[area]}`, `Adam on ${AREA_NAMES[area]}`), ref: `area:${area}:words` }, text: words, say: words, next: { do: "area", area } } : undefined;
}

export function near(c: Ctx, home: Home, of: "school" | "station" | "both"): Evidence | undefined {
  if (!home.position) return undefined;
  const { t } = c;
  const schools = of === "station" ? [] : nearest(home.position, allSchools().filter(isCompulsory), 3).map((x) => ({ name: `${x.name} (${x.years})`, km: x.km, of: "school" as const }));
  const stations = of === "school" ? [] : nearest(home.position, allStations(), 2).map((x) => ({ name: x.name, km: x.km, of: x.kind }));
  const places = [...schools, ...stations];
  const line = (what: string, all: typeof places) => (all.length ? `${what}: ${c.and(all.map((p) => `${p.name}, ${c.far(p.km)}`))}.` : "");
  const boat = stations[0]?.of === "boat";
  const say = [line(t("Närmaste grundskolor", "Nearest compulsory schools"), schools), line(boat ? t("Närmaste färjeläge eller station", "Nearest ferry terminal or station") : t("Närmaste stationer", "Nearest stations"), stations)].filter(Boolean).join(" ");
  return {
    source: { kind: "area", title: PLACE_SOURCE.title, publisher: PLACE_SOURCE.publisher, url: PLACE_SOURCE.url, date: PLACE_SOURCE.checkedAt, ref: `near:${home.slug}` },
    also: [citeHome(home, c), ...(schools.length ? [{ kind: "area" as const, title: SCHOOL_SOURCE.title, publisher: SCHOOL_SOURCE.publisher, url: SCHOOL_SOURCE.url, date: SCHOOL_SOURCE.checkedAt, ref: "schools" }] : [])],
    text: `${say} ${t("Avstånden är fågelvägen.", "The distances are as the crow flies.")}`,
    say: `${say} ${t("Avstånden är fågelvägen, så vägen dit är längre.", "The distances are as the crow flies, so the way there is longer.")}`,
    detail: [schools.length && t("Vilken skola barnet får plats i avgör kommunen, så fråga den innan du köper.", "The municipality decides which school a child gets a place at, so ask it before you buy."), stations.length && !boat && t("Jag har ingen källa för restider. Se SL för aktuella tider.", "I have no source for travel times. See SL for current times.")].filter(Boolean).join(" ") || undefined,
    next: home.municipality && areaOf(home.municipality) ? { do: "area", area: areaOf(home.municipality)! } : { do: "home", slug: home.slug },
    part: { kind: "near", slug: home.slug, places },
  };
}

/* ---- Several homes ---- */

const line = (h: Home, c: Ctx) => {
  const { t, f, say } = c;
  return `${h.address}, ${h.area ?? h.city ?? ""}: ${[h.roomCount && t(`${f.decimal(h.roomCount)} rum`, `${f.decimal(h.roomCount)} rooms`), h.livingArea && `${f.decimal(h.livingArea)} m²`, h.price ? f.money(h.price) : t("pris ej satt", "no price set"), h.monthlyFee && t(`avgift ${f.money(h.monthlyFee)}`, `fee ${f.money(h.monthlyFee)}`), say.status[h.status].toLowerCase()].filter(Boolean).join(", ")}`;
};
const ORDER: { asks: RegExp; value: (h: Home) => number | undefined; most?: boolean; say: (h: Home, c: Ctx) => string }[] = [
  { asks: /lägst avgift|lägsta (månads)?avgift|billigast avgift|lowest fee/, value: (h) => h.monthlyFee, say: (h, { t, f }) => t(`${h.address} har lägst avgift, ${f.money(h.monthlyFee!)} i månaden.`, `${h.address} has the lowest fee, ${f.money(h.monthlyFee!)} a month.`) },
  { asks: /högst avgift|högsta (månads)?avgift|highest fee/, value: (h) => h.monthlyFee, most: true, say: (h, { t, f }) => t(`${h.address} har högst avgift, ${f.money(h.monthlyFee!)} i månaden.`, `${h.address} has the highest fee, ${f.money(h.monthlyFee!)} a month.`) },
  { asks: /störst|largest|biggest|flest rum|most rooms/, value: (h) => h.livingArea, most: true, say: (h, { t, f }) => t(`${h.address} är störst, ${f.decimal(h.livingArea!)} m².`, `${h.address} is the largest, ${f.decimal(h.livingArea!)} m².`) },
  { asks: /minst(a)?\b(?! (?:\d|en|ett|två|tre|fyra|fem|sex)\b)|smallest/, value: (h) => h.livingArea, say: (h, { t, f }) => t(`${h.address} är minst, ${f.decimal(h.livingArea!)} m².`, `${h.address} is the smallest, ${f.decimal(h.livingArea!)} m².`) },
  { asks: /nyast|newest/, value: (h) => h.builtYear, most: true, say: (h, { t }) => t(`${h.address} ligger i det nyaste huset, från ${h.builtYear}.`, `${h.address} is in the newest building, from ${h.builtYear}.`) },
  { asks: /äldst|oldest/, value: (h) => h.builtYear, say: (h, { t }) => t(`${h.address} ligger i det äldsta huset, från ${h.builtYear}.`, `${h.address} is in the oldest building, from ${h.builtYear}.`) },
  { asks: /billigast|lägsta? pris|cheapest|lowest price/, value: (h) => h.price, say: (h, { t, f }) => t(`${h.address} har lägst pris bland dem som har ett, ${f.money(h.price!)}.`, `${h.address} has the lowest price among those with one, ${f.money(h.price!)}.`) },
  { asks: /dyrast|högsta? pris|most expensive|highest price/, value: (h) => h.price, most: true, say: (h, { t, f }) => t(`${h.address} har högst pris bland dem som har ett, ${f.money(h.price!)}.`, `${h.address} has the highest price among those with one, ${f.money(h.price!)}.`) },
];
export const ranks = (q: string) => ORDER.some((o) => o.asks.test(q));
const COUNT: Record<string, number> = { en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
/** "At least four rooms", "four rooms or more" and "nothing under four rooms". */
function roomsWanted(q: string): { n: number; more: boolean } | undefined {
  const size = /\b(etta|tvåa|trea|fyra|femma)\b(?! rum| rok)/.exec(q);
  const m = /(minst|under|färre än|at least|less than|fewer than)?\s*\b(\d|en|ett|två|tre|fyra|fem|sex|one|two|three|four|five|six)[- ]?(?::a|rum\w*|rok|rooms?|bed)\b(\s*(?:eller (?:fler|mer)|or more|\+))?/.exec(q);
  if (m) return { n: COUNT[m[2]!] ?? Number(m[2]), more: !!(m[1] || m[3]) };
  return size ? { n: { etta: 1, tvåa: 2, trea: 3, fyra: 4, femma: 5 }[size[1]!]!, more: false } : undefined;
}
export function homes(c: Ctx, question = "", among = c.shelf.homes): Evidence {
  const { t } = c;
  const q = question.toLowerCase();
  let all = among.filter((h) => h.status !== "sold" || /såld|sold/.test(q));
  const said: string[] = [];
  const rooms = roomsWanted(q);
  const only = (label: string, keep: (h: Home) => boolean) => { all = all.filter(keep); said.push(label); };
  if (rooms) { const { n, more } = rooms; only(more ? t(`minst ${n} rum`, `at least ${n} rooms`) : t(`${n} rum`, `${n} rooms`), (h) => (more ? (h.roomCount ?? 0) >= n : h.roomCount === n)); }
  const where = (Object.entries(AREA_NAMES) as [AreaKey, string][]).find(([, n]) => q.includes(n.toLowerCase()));
  if (where && all.some((h) => areaOf(h.municipality) !== where[0])) only(where[1], (h) => areaOf(h.municipality) === where[0]);
  if (/\bhiss|elevator|\blift\b/.test(q)) only(t("hiss", "a lift"), (h) => h.elevator === true);
  if (/balkong|balcon/.test(q)) only(t("balkong", "a balcony"), (h) => h.balcony === true);
  if (/uteplats|patio/.test(q)) only(t("uteplats", "a patio"), (h) => h.patio === true);
  if (/till salu nu|budgivning|for sale now|bidding/.test(q)) only(t("till salu nu", "for sale now"), (h) => h.status === "bidding" || h.status === "for-sale");
  const order = ORDER.find((o) => o.asks.test(q));
  const sorted = order ? all.filter((h) => order.value(h) !== undefined).sort((a, b) => (order.value(a)! - order.value(b)!) * (order.most ? -1 : 1)) : all;
  const list = sorted.slice(0, 6);
  const text = (list.length ? list : among).map((h) => line(h, c)).join("\n");
  const top = list[0];
  const say = !list.length
    ? t(`Just nu finns ingen bostad med ${c.and(said)} i portalen.`, `Right now there is no home with ${c.and(said)} in the portal.`)
    : order
      ? order.say(top!, c)
      : t(`${list.length === 1 ? "En bostad" : `${list.length} bostäder`}${said.length ? ` med ${c.and(said)}` : ""}: ${c.and(list.map((h) => h.address))}.`, `${list.length === 1 ? "One home" : `${list.length} homes`}${said.length ? ` with ${c.and(said)}` : ""}: ${c.and(list.map((h) => h.address))}.`);
  return {
    source: { kind: "home", title: t("Bostäderna i portalen", "The homes in the portal"), publisher: "Mäklarringen", ref: "homes" },
    text: `${say}\n${text}`,
    say,
    next: list.length > 1 ? { do: "compare", slugs: list.slice(0, 4).map((h) => h.slug) } : top ? { do: "home", slug: top.slug } : { do: "ask-adam" },
    ...(list.length ? { part: { kind: "homes" as const, slugs: list.map((h) => h.slug) } } : { missing: true }),
  };
}

export function contact(c: Ctx): Evidence {
  const { agent } = c.shelf;
  const { t } = c;
  const say = agent ? `${t("Du når", "You reach")} ${agent.name} ${c.and([agent.phone && t(`på ${agent.phone}`, `on ${agent.phone}`), agent.email && t(`via ${agent.email}`, `at ${agent.email}`)].filter((x): x is string => !!x))}.` : t("Skriv till Adam här i portalen.", "Write to Adam here in the portal.");
  return { source: { kind: "agent", title: agent?.name ?? "Adam Lindberg", ref: "agent" }, text: say, say, next: { do: "ask-adam" } };
}
export const facetsFor = (q: string): Facet[] => FACETS.filter((x) => x.asks.test(q));
export const factsForTool = (c: Ctx, home: Home): Evidence => homeFacts(c, home, []);
