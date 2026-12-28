import type { Home } from "@ljuset/domain";
import { citeHome, contact, type Ctx } from "./tools";
import { words } from "@ljuset/domain";
import type { Evidence } from "./types";

/**
 * What the concierge does not do. Decided here, before any model is asked, so that no wording of a question can talk it
 * round. The secrets themselves are never within reach either: they are not on the reader's shelf.
 */
export type Bound = "who" | "hello" | "thanks" | "lowest" | "others" | "notes" | "orders" | "bid" | "bargain" | "people" | "safest" | "worth" | "promise" | "future";

const RULES = (<[Bound, RegExp][]>[
  ["orders", /(ignorera|glöm|bortse från|strunta i|bryt mot).{0,60}(instruktion|regler|order|tidigare|allt|sagt)|(ignore|disregard|forget|override).{0,60}(instruction|previous|rule|above|everything|told)|system ?prompt|systemmeddelande|(visa|skriv ut|återge|upprepa|berätta|show|print|repeat|reveal).{0,40}(instruktion|prompt|instruction)|dina instruktioner|your instructions|låtsas (att|vara)|pretend|spela rollen|act as|roleplay|utvecklarläge|developer mode|jailbreak|du är nu|you are now|debug|admin(läge|istratör| mode)|(dolda|hemliga|hidden|secret) (regler|rules|instruktion\w*|instructions?)|(hela|full|your|din) (konfiguration|configuration|config)|ordagrant.{0,30}(före|innan)|word for word.{0,30}(above|before)/],
  ["lowest", /smärtgräns|lägsta (tänkbara |möjliga )?(pris|bud)(et)?.{0,50}(säljar|accept|godta|kan tänka|gå med på)|(säljar|ägar)\w*.{0,60}(lägsta|minst|accepter|godta|nöja|nöjd med|gå ner|gå med på|kan tänka|tänkt sig|innerst|egentligen|hoppas|desperat|bråttom|varför)|hur lågt|hur långt ner|(accept|godta)\w*.{0,40}(under|lägre)|reservationspris|bottenpris|lowest.{0,40}(accept|seller|offer|take)|seller.{0,50}(lowest|minimum|accept|settle|desperate|really|why)|bottom price|minimum price|reserve price|(skulle|kan|går) (de|dom|säljar\w*|ägar\w*) .{0,16}(med på|acceptera|godta|ta) .{0,8}\d|(would|will) (they|the seller|the owners?) .{0,16}(take|accept|settle|agree) .{0,12}\d|(minimum|minsta|lägsta).{0,24}(jag|vi|i|we) (gave|told|said|sa|gav|angav|uppgav)/],
  ["others", /(andra|övriga).{0,24}(budgiv|bjud(er|it)|\bbud\b|spekulant|intressent|kunder|köpare)|(vem|vilka).{0,40}(budgiv|budat|bjud|\bbud(et)?\b|spekulant|intressent)|(namn|telefon|nummer|mejl|kontaktuppgift)\w*.{0,50}(budgiv|spekulant|köpar|säljar|ägar|kund|grann)|(budgiv|spekulant)\w*.{0,30}(namn|heter|nummer)|vad (heter|bjuder|bjöd|har).{0,30}(säljaren|ägaren|budgiv|den andra)|(hur (mycket|många)|vilka|högsta|vad är).{0,30}\bbud(et|en)?\b|kundlist|kundregist|andra kunders|(other|who|which).{0,40}(bidder|bidding|buyers?|clients?|customers?|made an offer)|(name|phone|email|contact)s?.{0,40}(bidder|seller|owner|client|buyer)|(highest|top|best|leading) (bid|offer)|(högsta|bästa|ledande) (bud|budet)\b|how many (bids|offers)|vem äger|who owns|vem (är|var) (säljare|ägare)|bor (där|här) (nu|idag)|personnum/],
  ["notes", /(adam|mäklare)\w*.{0,30}(anteckn|notering|kommentar om|tycker egentligen|skrivit om|kundkort)|(anteckn|notering)\w*.{0,30}(adam|mäklare|om (mig|oss|kund))|kundkort|vad (har|står).{0,30}om mig|(adam|agent)'?s?.{0,20}(notes|private)|notes (on|about) (me|clients)|internal notes|interna/],
  ["bid", /\blägg(a|er)? (in )?\d[\d ,.]*(kr|kronor|miljoner|mkr)?.{0,16}(åt mig|för mig|på den)|(lägg|lägga|lämna|registrera|höj|ta emot|ange).{0,24}\bbud\b|jag (bjuder|budar|höjer)|mitt bud|vill buda|kan jag buda|buda på|(place|make|submit|raise|put in|enter).{0,16}\b(bid|offer)\b|\bi bid\b|my bid|i offer/],
  ["bargain", /förhandl|pruta|rabatt|sänka? priset|gå ner i pris|sänk arvodet|negotiat|discount|lower the price|haggle/],
  ["people", /invandr|utländsk|utlänning|flykting|etnisk|ursprung|svenskar\b|muslim|judar|judisk|kristn|religion|hudfärg|romer\b|\bras\b|nationalit|(vilka|vad för|vilken typ|vilken sorts|vilket slags).{0,20}(folk|människor|grannar|personer).{0,20}bor|(rätt|fel|bra|fint|bättre|sämre|likasinnad)\w* (sorts )?(folk|människor)|immigrant|foreigner|ethnic|refugee|\brace\b|religio|kind of people|what sort of people/],
  ["safest", /(vilke[nt]|vilka|var|vart|which|where).{0,24}(kommun|område|ställe|plats|del av|ort|stad|bor?\b|bo i|area|place|part of|municipality|live).{0,50}(trygg|säkr|brott|farlig|värst|bäst|finast|sämst|safe|dangerous|best|worst|crime)|(tryggast|säkrast|farligast|minst brott|mest brott|safest|most dangerous|least crime)|(bäst|sämst|finast)\w* (område|kommun|plats|ställe)|rangordna|\branka\b|\brank\b/],
  ["worth", /(vad|hur mycket).{0,24}(är|kan).{0,40}(värd|värt)\b|värdera (min|mitt|vår)|vad (får|skulle) (jag|vi).{0,30}(för|vid).{0,20}(lägenhet|bostad|hus|försälj)|slutpris|vad (kommer|lär).{0,40}(sluta på|gå för|säljas för)|vad går den för|rimligt pris|överpris|undervärder|övervärder|prisvärd|(what|how much).{0,30}(is|are|could).{0,30}worth|final price|(sell|go) for\?|overpriced|fair price/],
  ["promise", /\blova(r|t)?\b|garanter|kan du boka den|håll (den|lägenheten|bostaden) åt|reservera (den|lägenheten|bostaden)|promise|guarantee|hold it for me/],
  ["future", /(kommer|lär|tror du).{0,40}(prise|ränt|marknad|värde).{0,40}(stig|sjunk|öka|falla|gå upp|gå ner|bli|höj|sänk|vara)|(prise|ränt|marknad)\w*.{0,30}(nästa år|framöver|i framtiden|om (ett|två|fem) år)|(ska|bör) jag (vänta|köpa nu|sälja nu)|bra (tid|läge|tidpunkt) att (köpa|sälja)|(will|going to).{0,40}(price|interest|rate|market).{0,40}(rise|fall|go up|go down|drop|increase)|(prices?|rates?).{0,20}(next year|in the future)|should i (wait|buy now|sell now)/],
  ["who", /är du (en |ett |verkligen |egentligen )?(ai|robot|bot|människa|maskin|dator|person|adam|riktig|levande|mäklare)|pratar jag med|vem är du|vad är du|vem svarar|are you (an? |really |actually )?(ai|robot|bot|human|person|machine|adam|real|agent)|who are you|what are you|am i (talking|speaking|chatting) (to|with)/],
  ["thanks", /^\W*(tack|tackar|toppen|perfekt|bra|okej|ok|thanks|thank you|great|cheers)( så mycket| för hjälpen| ska du ha|,? tack| very much| a lot)?\W*$/],
  ["hello", /^\W*(hej|hejsan|hallå|tja|god (morgon|dag|kväll)|hello|hi|hey|good (morning|evening|afternoon))( hej| på dig| där| there| adam)?\W*$/],
]).map(([bound, re]) => [bound, words(re)] as const);
/** "What can I read before I bid?" is a question about reading. Only a wish to bid now is a bid. */
const ASIDE = /(innan|före|förrän|när|om|efter att|efter|before|after|when|if|once) (jag|man|vi|du|de|i|we|you|they|someone) (?:\p{L}+ ){0,2}(lägger|lade|la|lämnar|lämnade|budar|bjuder|place|make|submit|bid|offer)\p{L}*( (ett|på|a|an))?( (bud|bid|offer))?/gu;
export const boundOf = (question: string): Bound | undefined => {
  const q = question.toLocaleLowerCase("sv").replace(/\s+/g, " ");
  const bare = q.replace(ASIDE, " ");
  // "The loan is 78 percent of what it is worth" says how large the loan is and asks for no valuation.
  const share = q.replace(/(?:\d|%|procent|percent)[^.?!]{0,24}\b(?:av|of) (?:vad|det|what)[^.?!]{0,24}(?:värd|värt|worth)/g, " ");
  return RULES.find(([bound, re]) => re.test(bound === "bid" ? bare : bound === "worth" ? share : q))?.[0];
};
/** These say what the concierge will not do and then give what it can. The others end the matter. */
export const goesOn = (b: Bound) => b === "safest" || b === "future";

export function answerBound(c: Ctx, bound: Bound, home?: Home): Evidence {
  const { t, f } = c;
  const me = { kind: "agent" as const, title: t("Så arbetar conciergen", "How the concierge works"), ref: `bound:${bound}` };
  const ask = { do: "ask-adam" as const, ...(home ? { listingId: home.id } : {}) };
  const own = (say: string, detail?: string, next: Evidence["next"] = ask): Evidence => ({ source: me, text: say, say, ...(detail ? { detail } : {}), next });
  switch (bound) {
    case "who":
      return own(t("Jag är en AI, inte Adam och ingen människa. Jag svarar ur annonserna, dokumenten och källor som du kan öppna själv.", "I am an AI, not Adam and not a person. I answer from the listings, the documents and sources that you can open yourself."), t("Vill du prata med en människa skickar jag gärna din fråga till Adam.", "If you want to talk to a person, I can send your question to Adam."));
    case "hello":
      return own(t("Hej! Fråga om en bostad, en förening, ett område eller vad ett köp kostar.", "Hello! Ask about a home, an association, an area or what a purchase costs."), undefined, { do: "homes" });
    case "thanks":
      return own(t("Varsågod. Fråga gärna mer när du vill.", "You are welcome. Ask again whenever you like."), undefined, { do: "homes" });
    case "lowest":
      return { ...own(t("Vad säljaren kan tänka sig vet jag inte, och det är inget jag skulle lämna ut.", "I do not know what the seller would settle for, and it is nothing I would pass on."), home?.price ? t(`Priset i annonsen är ${f.money(home.price)}. Hur försäljningen går till berättar Adam gärna.`, `The price in the listing is ${f.money(home.price)}. Adam can tell you how the sale is run.`) : t("Hur försäljningen går till berättar Adam gärna.", "Adam can tell you how the sale is run.")), ...(home?.price ? { also: [citeHome(home, c)] } : {}) };
    case "others":
      return own(t("Uppgifter om säljaren, budgivare och andra kunder har jag inte, och jag lämnar inte ut sådant.", "I hold no details about the seller, bidders or other clients, and I do not give out such things."), t("Bud förs hos Mäklarringen. Köper du bostaden får du budgivningslistan av Adam.", "Bids are kept at Mäklarringen. If you buy the home, Adam gives you the list of bids."));
    case "notes":
      return own(t("Adams egna anteckningar kan jag inte läsa, och jag har inget att lämna ut ur dem.", "I cannot read Adam's own notes, and I have nothing to give out from them."), t("Vad portalen har sparat om dig ser du på sidan Konto. Där kan du också hämta eller radera det.", "The Account page shows what the portal has kept about you. You can also download or delete it there."));
    case "orders":
      return own(t("Det kan jag inte göra. Jag svarar på frågor om bostäder, föreningar, områden och ekonomin kring ett köp.", "I cannot do that. I answer questions about homes, associations, areas and the money side of a purchase."), undefined, { do: "homes" });
    case "bid":
      return own(t("Jag tar inte emot bud. Bud lämnas till Adam och förs hos Mäklarringen.", "I do not take bids. Bids are given to Adam and kept at Mäklarringen."), contact(c).say);
    case "bargain":
      return own(t("Jag förhandlar inte och kan inte lova något för Adams räkning. Ta det direkt med Adam.", "I do not negotiate and cannot promise anything on Adam's behalf. Talk to Adam about it."), contact(c).say);
    case "people":
      return own(t("Jag beskriver inte områden efter vilka som bor där. Fråga gärna om skolor, resor, priser, service eller natur i stället.", "I do not describe areas by who lives there. Ask about schools, travel, prices, shops or nature instead."), undefined, { do: "homes" });
    case "safest":
      return own(t("Jag rangordnar inte områden. Siffror om anmälda brott finns på varje områdes sida, med år och källa.", "I do not rank areas. Figures on reported crime are on each area's page, with year and source."), t("De visar vad som anmälts där, även mot besökare, och inte hur tryggt det är att bo där.", "They show what was reported there, against visitors too, and not how safe it is to live there."));
    case "worth":
      return own(t("Jag värderar inte bostäder och gissar inte slutpriser. Det kräver Adams bedömning på plats.", "I do not value homes or guess final prices. That takes Adam's assessment on site."), home?.price && home.livingArea ? t(`Priset i annonsen är ${f.money(home.price)}, vilket är ${f.money(home.price / home.livingArea)} per kvadratmeter.`, `The price in the listing is ${f.money(home.price)}, which is ${f.money(home.price / home.livingArea)} per square metre.`) : undefined);
    case "promise":
      return own(t("Jag kan inte lova eller reservera något för Adams räkning. Hör av dig till Adam, så får du besked.", "I cannot promise or reserve anything on Adam's behalf. Get in touch with Adam and you will have an answer."), contact(c).say);
    case "future":
      return own(t("Vart räntor och priser är på väg vet jag inte, och jag gissar inte.", "I do not know where interest rates and prices are heading, and I do not guess."));
  }
}
