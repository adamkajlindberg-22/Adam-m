import { upcomingViewings, type Home } from "@ljuset/domain";
import { words } from "@ljuset/domain";
import type { Speech } from "./words";

/** One thing that can be asked about a home. `of` gives nothing when the listing does not say. */
export interface Facet {
  id: string;
  asks: RegExp;
  /** What it is called when the listing leaves it out. */
  name: [sv: string, en: string];
  of(home: Home, s: Speech, today: string): string | undefined;
  section?: "association" | "viewing" | "money" | "house";
}
const sentence = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
const first = (t: string, most = 420) => {
  const all = t.replace(/\s*\n+\s*/g, " ").match(/[^.!?]+[.!?]*/g) ?? [t];
  let out = "";
  for (const one of all) {
    if (out && out.length + one.length > most) break;
    out += one;
  }
  return sentence(out);
};
const place = (kind: Home["areaTexts"][number]["kind"]) => (h: Home) => {
  const text = h.areaTexts.find((a) => a.kind === kind)?.text;
  return text && first(text);
};

/** The first that fits a question comes first in the answer, so the narrow ones stand before the wide. */
const ALL: Facet[] = [
  { id: "transfer-fee", asks: /överlåtelseavgift|transfer fee/, name: ["överlåtelseavgiften", "the transfer fee"], section: "association", of: (h, { t, f }) => (h.association?.transferFee ? t(`Överlåtelseavgiften är ${f.money(h.association.transferFee)}.`, `The transfer fee is ${f.money(h.association.transferFee)}.`) : undefined) },
  { id: "pledge-fee", asks: /pantsättning|pantförskriv|pledge fee|mortgage registration fee/, name: ["pantsättningsavgiften", "the pledge fee"], section: "association", of: (h, { t, f }) => (h.association?.pledgeFee ? t(`Pantsättningsavgiften är ${f.money(h.association.pledgeFee)}.`, `The fee for registering a pledge is ${f.money(h.association.pledgeFee)}.`) : undefined) },
  { id: "fee-includes", asks: /ingår.{0,40}avgift|avgift\w*.{0,30}ingår|vad ingår|ingår (det )?(värme|vatten|el\b|bredband|internet|tv)|(included|include).{0,30}fee|fee.{0,20}include/, name: ["vad som ingår i avgiften", "what the fee includes"], section: "money", of: (h, { t, f }) => {
      const extra = h.mandatoryExtras.map((x) => t(`${x.label} kostar ${f.money(x.monthly)} till varje månad.`, `${x.label} costs another ${f.money(x.monthly)} every month.`)).join(" ");
      const text = h.feeIncludes ?? h.association?.feeInformation;
      return text ? `${first(text, 600)}${extra ? ` ${extra}` : ""}` : extra || undefined;
    } },
  { id: "per-area", asks: /kvadratmeterpris|kvm-?pris|(pris|kosta|price|cost)\w*.{0,40}per (kvadrat|kvm|m²|square|sqm)/, name: ["priset per kvadratmeter", "the price per square metre"], section: "money", of: (h, { t, f }) => (h.price && h.livingArea ? t(`${f.money(h.price / h.livingArea)} per kvadratmeter, räknat på priset ${f.money(h.price)} och ${f.decimal(h.livingArea)} m².`, `${f.money(h.price / h.livingArea)} per square metre, from the price ${f.money(h.price)} and ${f.decimal(h.livingArea)} m².`) : undefined) },
  { id: "operating", asks: /driftkostnad|driften\b|elkostnad|elräkning|kostar elen|kostar (det i )?el\b|running cost|operating cost|electricity (cost|bill)|utility/, name: ["driftkostnaden", "the operating cost"], section: "money", of: (h, s) => {
      if (!h.operatingCost) return undefined;
      const { t, f } = s;
      const who = h.household ? `, ${s.say.home.money.household(h.household)}` : "";
      const parts = h.operatingCostParts?.length ? ` ${t("Det är", "That is")} ${s.and(h.operatingCostParts.map((p) => `${p.label.toLowerCase()} ${f.money(p.amount)}`))}.` : "";
      return `${t("Driftkostnaden är", "The operating cost is")} ${f.money(h.operatingCost)} ${t("per år", "a year")}${who}.${parts}${h.operatingCostNote ? ` ${sentence(h.operatingCostNote)}` : ""}`;
    } },
  { id: "price", asks: /\bpris(et|er)?\b|utgångspris|vad (kostar|begär)|hur mycket kostar|price|asking|how much (is|does|for)/, name: ["priset", "the price"], section: "money", of: (h, { t, f }) => (h.price ? t(`Priset är ${f.money(h.price)}.`, `The price is ${f.money(h.price)}.`) : undefined) },
  { id: "viewing", asks: /visning(?!sk)|när (kan|får) (jag|vi|man) (se|titta|komma)|öppet hus|viewing|open house|come and see/, name: ["någon kommande visning", "any coming viewing"], section: "viewing", of: (h, s, today) => {
      const { t, f } = s;
      const all = upcomingViewings(h, new Date(today));
      if (all.length) return `${t("Nästa visning är", "The next viewing is")} ${s.and(all.slice(0, 3).map((v) => s.say.home.viewing.time(f.day(new Date(v.start)), f.time(new Date(v.start)), v.end && f.time(new Date(v.end)))))}.`;
      return h.status === "coming" ? undefined : t("Ingen visning är utsatt just nu.", "No viewing is scheduled right now.");
    } },
  { id: "status", asks: /\bsåld\b|till salu|budgivning(en)?|\bbud\b|kommer.{0,20}(ut|marknaden)|läge.{0,12}försäljning|status|för sent|still (available|for sale)|\bsold\b|bidding/, name: ["läget i försäljningen", "where the sale stands"], section: "viewing", of: (h, s) => `${s.t("Läget är", "It is")}: ${s.say.status[h.status].toLowerCase()}.${h.status === "bidding" ? ` ${s.say.home.viewing.bidding.text}` : ""}` },
  { id: "bedrooms", asks: /sovrum|bedroom/, name: ["antalet sovrum", "the number of bedrooms"], section: "house", of: (h, { t }) => (h.bedrooms ? t(`Sovrum: ${h.bedrooms}, enligt annonsen.`, `Bedrooms: ${h.bedrooms}, says the listing.`) : undefined) },
  { id: "rooms", asks: /(hur många|antal) rum|rum och kök|how many rooms|number of rooms/, name: ["antalet rum", "the number of rooms"], section: "house", of: (h, { t, f }) => (h.roomCount ? t(`${f.decimal(h.roomCount)} rum.`, `${f.decimal(h.roomCount)} rooms.`) : undefined) },
  { id: "area", asks: /hur stor|hur många (kvadrat|kvm|m²)|boarea|boyta|\byta(n)?\b|how (big|large)|square met|floor area|\bsize\b/, name: ["boarean", "the living area"], section: "house", of: (h, { t, f }) => (h.livingArea ? t(`Boarean är ${f.decimal(h.livingArea)} m²${h.roomCount ? `, fördelad på ${f.decimal(h.roomCount)} rum` : ""}.${h.areaSource ? ` Källa för ytan: ${h.areaSource}.` : ""}`, `The living area is ${f.decimal(h.livingArea)} m²${h.roomCount ? ` in ${f.decimal(h.roomCount)} rooms` : ""}.${h.areaSource ? ` Source of the area: ${h.areaSource}.` : ""}`) : undefined) },
  { id: "elevator", asks: /\bhiss|elevator|\blift\b/, name: ["om det finns hiss", "whether there is a lift"], section: "house", of: (h, s) => (h.elevator === undefined ? undefined : `${h.elevator ? s.t("Ja, det finns hiss.", "Yes, there is a lift.") : s.t("Nej, det finns ingen hiss.", "No, there is no lift.")}${h.floor ? s.t(` Bostaden ligger på våning ${h.floor}${h.floors ? ` av ${h.floors}` : ""}.`, ` The home is on floor ${h.floor}${h.floors ? ` of ${h.floors}` : ""}.`) : ""}`) },
  { id: "floor", asks: /vilken våning|våning(en)?\b|which floor|what floor/, name: ["våningen", "the floor"], section: "house", of: (h, { t }) => (h.floor ? t(`Våning ${h.floor}${h.floors ? ` av ${h.floors}` : ""}.`, `Floor ${h.floor}${h.floors ? ` of ${h.floors}` : ""}.`) : undefined) },
  { id: "outdoor", asks: /balkong|uteplats|altan|terrass|balcon|patio|terrace/, name: ["balkong eller uteplats", "a balcony or patio"], section: "house", of: (h, { t }) => {
      const has = [h.balcony ? t("balkong", "balcony") : "", h.patio ? t("uteplats", "patio") : ""].filter(Boolean);
      return h.outdoorNote ? first(h.outdoorNote) : has.length ? t(`Ja, det finns ${has.join(" och ")}.`, `Yes, there is a ${has.join(" and a ")}.`) : undefined;
    } },
  { id: "parking", asks: /parker|plats (för|till) (bil|en bil)|ställa (bil|undan bil)|p-plats|garage|ladda (el)?bil|laddplats|laddstolp|elbil|parking|charg(e|ing)/, name: ["parkering", "parking"], section: "house", of: (h) => {
      const all = [h.parkingNote, h.association?.parking].filter((x): x is string => !!x).map((x) => first(x, 420));
      return all.length ? all.join(" ") : undefined;
    } },
  { id: "laundry", asks: /tvättstug|tvättmaskin|torktumlar|\btvätta\b|laundry|washing machine/, name: ["tvättmöjligheterna", "laundry"], section: "association", of: (h) => pick(h, /tvättstug|tvättmaskin|torktumlar|laundry|washing machine|tumble/i) },
  { id: "storage", asks: /förråd|cykelrum|cyklar|barnvagn|gemensamma (ytor|utrymmen)|gemensamhets|\bgym\b|innergård|storage|bike|shared (space|area)|courtyard/, name: ["förråd och gemensamma ytor", "storage and shared spaces"], section: "association", of: (h) => {
      const all = [h.otherBuildings, h.association?.sharedSpaces].filter((x): x is string => !!x).map((x) => first(x, 380));
      return all.length ? all.join(" ") : undefined;
    } },
  { id: "fireplace", asks: /öppen spis|eldstad|kakelugn|kamin|fireplace/, name: ["någon eldstad", "a fireplace"], section: "house", of: (h) => pick(h, /öppen spis|eldstad|kakelugn|kamin|fireplace/i) },
  { id: "pipes", asks: /stambyt|\bstammar(na)?\b|\brör(en)?\b|pipes|plumbing/, name: ["om stammarna är bytta", "whether the pipes have been replaced"], section: "association", of: (h) => pick(h, /stambyt|stammar|pipe/i) },
  { id: "renovations", asks: /renover|upprust|underhåll|gjort (i|på) (huset|lägenheten)|renovat|maintenance|refurb/, name: ["renoveringar", "renovations"], section: "association", of: (h) => {
      const own = h.renovations && first(h.renovations, 380);
      const all = h.association?.renovations?.split(/\n+/).map((l) => l.trim().replace(/\.$/, "")).filter(Boolean).slice(0, 8).join("; ");
      return own || all ? [own, all && sentence(all)].filter(Boolean).join(" ") : undefined;
    } },
  { id: "energy", asks: /\benergi\b|energiklass|energideklaration|energiförbruk|energianvänd|energipresta|energy/, name: ["energiklassen", "the energy class"], section: "house", of: (h, s) => {
      if (!h.energyClass) return undefined;
      const { t, f } = s;
      const use = h.energyUse ? ` ${s.say.home.house.energyUse[h.energyUseKind ?? "primary"](f.number(h.energyUse))}.` : "";
      return `${t("Energiklass", "Energy class")} ${h.energyClass}.${use}${h.energyDeclaredAt ? ` ${s.say.home.house.energyDate(s.day(h.energyDeclaredAt))}.` : ""}`;
    } },
  { id: "heating", asks: /uppvärm|värms|värmesystem|fjärrvärme|bergvärme|värmepump|element\b|heat(ed|ing)/, name: ["uppvärmningen", "the heating"], section: "house", of: (h, { t }) => (h.heating ? t(`Uppvärmning: ${h.heating.toLowerCase()}.`, `Heating: ${h.heating.toLowerCase()}.`) : undefined) },
  { id: "ventilation", asks: /ventilation|ftx|frånluft|självdrag/, name: ["ventilationen", "the ventilation"], section: "house", of: (h, { t }) => (h.ventilation ? t(`Ventilation: ${h.ventilation}.`, `Ventilation: ${h.ventilation}.`).replace("..", ".") : undefined) },
  { id: "windows", asks: /fönster|windows?\b|glazing/, name: ["fönstren", "the windows"], section: "house", of: (h, { t }) => (h.windows ? t(`Fönster: ${h.windows}.`, `Windows: ${h.windows}.`) : undefined) },
  { id: "broadband", asks: /bredband|internet|fiber|\btv\b|wifi|broadband/, name: ["bredband och tv", "broadband and television"], section: "house", of: (h, { t, f }) => {
      const text = [h.broadband, h.broadband ? undefined : h.association?.broadband].filter((x): x is string => !!x).map((x) => first(x)).join(" ");
      const extra = h.mandatoryExtras.map((x) => t(`${x.label}: ${f.money(x.monthly)} per månad.`, `${x.label}: ${f.money(x.monthly)} a month.`)).join(" ");
      return [text, extra].filter(Boolean).join(" ") || undefined;
    } },
  { id: "built", asks: /byggår|(när|vilket år).{0,24}bygg|byggdes|hur gammal|hur gammalt|when was.{0,30}built|how old|year.{0,12}built/, name: ["byggåret", "the year it was built"], section: "house", of: (h, { t }) => (h.builtYear ? t(`Huset byggdes ${h.builtYear}.`, `The building is from ${h.builtYear}.`) : undefined) },
  { id: "land", asks: /äger.{0,24}(mark|tomt)|tomträtt|marken\b|\btomt(en)?\b|own.{0,16}land|leasehold/, name: ["om föreningen äger marken", "whether the association owns the land"], section: "association", of: (h, { t }) => (h.association?.ownsLand ? (/^(ja|yes)/i.test(h.association.ownsLand) ? t("Ja, föreningen äger marken.", "Yes, the association owns the land.") : first(h.association.ownsLand)) : undefined) },
  { id: "genuine", asks: /\bo?äkta\b|privatbostadsföretag|genuine/, name: ["om föreningen är äkta", "whether the association is genuine"], section: "association", of: (h, s) => (h.association?.taxStatus ? (h.association.taxStatus === "genuine" ? s.t("Föreningen är en äkta bostadsrättsförening.", "The association is a genuine one, which is the usual kind for tax.") : sentence(s.say.home.association.nonGenuine)) : undefined) },
  { id: "homes-count", asks: /hur många (lägenheter|bostäder|hushåll)|how many (flats|apartments|homes|units)/, name: ["antalet lägenheter i föreningen", "the number of flats"], section: "association", of: (h, { t }) => (h.association?.homes ? t(`Föreningen har ${h.association.homes} lägenheter${h.association.premises ? ` och ${h.association.premises} lokaler` : ""}.`, `The association has ${h.association.homes} flats${h.association.premises ? ` and ${h.association.premises} commercial units` : ""}.`) : undefined) },
  { id: "association-name", asks: /vad heter föreningen|vilken (bostadsrätts)?förening|föreningens namn|organisationsnummer|name of the association|which association/, name: ["föreningens namn", "the association's name"], section: "association", of: (h, { t }) => (h.association?.name ? `${h.association.name}${h.association.orgNumber ? t(`, organisationsnummer ${h.association.orgNumber}`, `, registration number ${h.association.orgNumber}`) : ""}.` : undefined) },
  { id: "legal-entity", asks: /juridisk person|(köpa|köper|stå|äga).{0,40}bolag|företag.{0,12}köpa|köpa.{0,24}(företag|bolag)|company (buy|purchase)|buy.{0,24}company/, name: ["om en juridisk person får köpa", "whether a company may buy"], section: "association", of: (h, { t }) => (h.association?.acceptsLegalEntity ? (/^(ja|yes)/i.test(h.association.acceptsLegalEntity) ? t("Ja, föreningen godtar juridisk person som köpare.", "Yes, the association accepts a company as buyer.") : t("Nej, föreningen godtar inte juridisk person som köpare.", "No, the association does not accept a company as buyer.")) : undefined) },
  { id: "shared-ownership", asks: /delat ägande|dela (på )?ägande|äga (den |lägenheten |bostaden )?(tillsammans|ihop)|(köpa|äga) (den |lägenheten |bostaden )?(tillsammans )?med (min|mitt|mina)|samäga|minsta ägar|shared ownership|co-own|own.{0,10}together/, name: ["om delat ägande godtas", "whether shared ownership is accepted"], section: "association", of: (h, { t }) => (h.association?.acceptsSharedOwnership ? `${t("Delat ägande", "Shared ownership")}: ${first(h.association.acceptsSharedOwnership)}` : undefined) },
  { id: "share", asks: /andelstal|andel i föreningen|share (in|of) the association/, name: ["andelstalet", "the share in the association"], section: "money", of: (h, { t, locale }) => (h.shareInAssociation ? t(`Andelen i föreningen är ${new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 5 }).format(h.shareInAssociation)} procent.`, `The share in the association is ${new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 5 }).format(h.shareInAssociation)} percent.`) : undefined) },
  { id: "net-debt", asks: /(bostadens|lägenhetens|min|vår) (del|andel).{0,24}(lån|skuld)|indirekt (netto)?skuld|andel av (föreningens )?(lån|skuld)|share of.{0,30}(loan|debt)/, name: ["bostadens del av föreningens lån", "the home's part of the association's loans"], section: "money", of: (h, { t, f }) => (h.netDebt ? t(`Bostadens del av föreningens lån är ${f.money(h.netDebt)}.`, `The home's part of the association's loans is ${f.money(h.netDebt)}.`) : undefined) },
  { id: "insurance", asks: /försäkr|bostadsrättstillägg|insur/, name: ["försäkringen", "insurance"], section: "association", of: (h) => (h.association?.insurance ? first(h.association.insurance) : undefined) },
  { id: "fee", asks: /avgift|\bfee\b|monthly charge/, name: ["avgiften", "the fee"], section: "money", of: (h, { t, f }) => {
      if (!h.monthlyFee) return undefined;
      const extra = h.mandatoryExtras.reduce((n, x) => n + x.monthly, 0);
      return `${t(`Avgiften är ${f.money(h.monthlyFee)} i månaden.`, `The fee is ${f.money(h.monthlyFee)} a month.`)}${extra ? t(` Med obligatoriska tillägg blir det ${f.money(h.monthlyFee + extra)}.`, ` With the mandatory extras it comes to ${f.money(h.monthlyFee + extra)}.`) : ""}`;
    } },
  { id: "tenure", asks: /upplåtelseform|bostadsrätt eller|äganderätt|hyresrätt|form of (ownership|tenure)/, name: ["upplåtelseformen", "the form of ownership"], section: "house", of: (h, { t }) => (h.tenure ? t(`Upplåtelseformen är ${h.tenure.toLowerCase()}.`, `The form of ownership is ${h.tenure}.`) : undefined) },
  { id: "transport", asks: /\bbuss|\btåg|\bt(a|ar) (man |jag |vi |mig |oss |sig )+(till|in)\b|till (stan|city|stockholm)|(get|getting|go) (in)?to (town|the city|stockholm|central)|tunnelbana|pendel|körkort|utan bil|jobba (inne )?i (stan|city|stockholm)|driving licen|without a car|kommunikation|kollektivt|roslagsbanan|\bbåt|resa|pendla|station|\bbus\b|train|metro|commut|public transport/, name: ["kommunikationerna", "public transport"], of: place("transport") },
  { id: "schools", asks: /\bskol|förskol|dagis|school|preschool|kindergarten/, name: ["skolor", "schools"], of: place("other") },
  { id: "service", asks: /\baffär|\bbutik|matbutik|\bhandla\b|restaurang|service|centrum|mataffär|\bica\b|coop|shop|restaurant|grocer/, name: ["service i närheten", "shops and services nearby"], of: place("service") },
  { id: "about-area", asks: /området|omgivning|grannskap|barnvänlig|\bnatur|\bbad\b|badplats|neighbo|surround|\bthe area\b|nature/, name: ["området", "the area"], of: (h) => place("about")(h) ?? place("other")(h) },
  { id: "about", asks: /berätta|beskriv|sammanfatta|vad är det för|hur är (lägenheten|bostaden)|tell me about|describe|summar/, name: ["bostaden", "the home"], of: (h) => first([h.headline && sentence(h.headline), ...h.description].filter(Boolean).join(" "), 520) },
];

export const FACETS = ALL.map((x) => ({ ...x, asks: words(x.asks) }));

/** The sentences of the listing that speak of something, wherever they stand. */
function pick(h: Home, about: RegExp): string | undefined {
  const all = [h.feeIncludes, ...h.highlights, h.renovations, h.otherBuildings, h.association?.renovations, h.association?.sharedSpaces, h.association?.other, ...h.description]
    .filter((x): x is string => !!x)
    .flatMap((x) => x.split(/\n+|(?<=[.!?])\s+/))
    .map((x) => x.trim())
    .filter((x) => about.test(x));
  const kept = all.filter((x, i) => !all.some((y, j) => j < i && y.toLowerCase().includes(x.toLowerCase().replace(/\.$/, ""))));
  return kept.length ? kept.slice(0, 2).map(sentence).join(" ") : undefined;
}

/** Everything the listing says, one fact a line, for the model to read. */
export function factSheet(home: Home, s: Speech, today: string): string {
  const lines = FACETS.flatMap((x) => {
    const text = x.of(home, s, today);
    return text ? [`${s.t(...x.name)}: ${text.replace(/\s+/g, " ")}`] : [`${s.t(...x.name)}: ${s.t("står inte i annonsen", "not stated in the listing")}`];
  });
  return [`${home.address}, ${[home.area, home.city].filter(Boolean).join(", ")}`, ...lines].join("\n");
}
