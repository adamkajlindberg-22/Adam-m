/** Everything the overview says. The homes it opens are put in when the version is packed. */
export interface Opens {
  home: { address: string; slug: string; id: string };
  /** Another home, so that not everything happens in the same one. */
  other: { address: string; slug: string; id: string };
  key: string;
  viewing: string;
  costs?: string;
}
/** Whose eyes the portal is seen through: Adam's own, nobody's in particular, or the made-up client's. */
type Eyes = "adam" | "" | "kim";
interface Step {
  id: string;
  to: string;
  eyes?: Eyes;
  name: string;
  what: string;
  /** New, or much changed, since the page was last updated. */
  fresh?: true;
}
interface Part {
  id: string;
  title: string;
  about: string;
  steps: Step[];
}
const studio = (locale: "sv" | "en", view = "") => `../#${locale === "en" ? "en-" : ""}studio${view && `-${view.replaceAll("_", "---").replaceAll(".", "--")}`}`;

export function partsIn(locale: "sv" | "en", o: Opens): Part[] {
  const sv = locale === "sv";
  const web = (page: string) => `../#${sv ? "" : "en-"}${page}`;
  const say = (a: string, b: string) => (sv ? a : b);
  return [
    {
      id: "besokare",
      title: say("Som besökare", "As a visitor"),
      about: say("Det alla möter innan de har en nyckel.", "What everyone meets before they have a key."),
      steps: [
        { id: "start", to: web("start"), eyes: "", name: say("Startsidan", "The first page"), what: say("De sex scenerna, från ljuset till nyckeln. Kartan syns nu bredvid korten.", "The six scenes, from the light to the key. The map now stands beside the cards."), fresh: true },
        { id: "bostader", to: web("bostader"), eyes: "", name: say("Alla bostäder", "All homes"), what: say("Annonskorten och filtren.", "The cards and the filters.") },
        { id: "kort", to: web(o.home.slug), eyes: "", name: say(`${o.home.address} i kortversion`, `${o.home.address}, the short version`), what: say("Så mycket ser den som inte har en nyckel. Kortare på mobilen, med kontakten längst ner.", "This much is shown to someone without a key. Shorter on a phone, with the way to you at the bottom."), fresh: true },
        { id: "guide", to: web("sa-gar-det-till"), eyes: "", name: say("Så går det till", "How it works"), what: say("Ett köp och en försäljning steg för steg, med källa till varje regel.", "A purchase and a sale step by step, with a source for every rule."), fresh: true },
        { id: "adam", to: web("adam"), eyes: "", name: say("Din profil", "Your profile"), what: say("Text, områden och länken till omdömena på Booli.", "Text, areas and the link to the reviews on Booli.") },
      ],
    },
    {
      id: "kund",
      title: say("Som köparen Kim", "As Kim, a buyer"),
      about: say("Kim är påhittad och har fått en nyckel av dig.", "Kim is made up and has been given a key by you."),
      steps: [
        { id: "nyckel", to: web(`nyckel-${o.key}`), eyes: "", name: say("Ta emot nyckeln", "Receive the key"), what: say("Sekvensen som öppnar portalen.", "The sequence that opens the portal.") },
        { id: "rum", to: web("mitt-rum"), eyes: "kim", name: say("Mitt rum", "My room"), what: say("Två utvalda bostäder, en fråga med svar och en visning som har varit.", "Two chosen homes, a question with its answer and a viewing that has been.") },
        { id: "hela", to: web(o.home.slug), eyes: "kim", name: say(`${o.home.address}, hela presentationen`, `${o.home.address}, the whole presentation`), what: say("Film, rum för rum, planritning, ljuset i rummet, dokument och en dag här.", "Film, room by room, floor plan, the light in the room, documents and a day here."), fresh: true },
        { id: "kalkyler", to: web("kalkyler"), eyes: "kim", name: say("Kalkylerna", "The calculators"), what: say("Fyra stycken: månadskostnad, vad du har råd med, när du säljer och att byta bostad.", "Four of them: the monthly cost, what you can afford, when you sell and moving home."), fresh: true },
        { id: "jamfor", to: web("sparade"), eyes: "kim", name: say("Sparade och jämförelse", "Saved and compared"), what: say("Spara några bostäder först, så ställs de sida vid sida.", "Save a few homes first, and they stand side by side.") },
        { id: "omraden", to: web("omraden"), eyes: "kim", name: say("Områdena", "The areas"), what: say("Skolor, resor och statistik för dina områden.", "Schools, travel and statistics for your areas.") },
        { id: "fraga", to: web("fraga"), eyes: "kim", name: say("Fråga portalen", "Ask the portal"), what: say("Här svarar den med källornas egna ord. AI:n är inte inkopplad.", "Here it answers in the sources' own words. The AI is not connected.") },
      ],
    },
    {
      id: "saljare",
      title: say("Som säljaren Kim", "As Kim, a seller"),
      about: say("Kim säljer också, och följer försäljningen här.", "Kim is selling too, and follows the sale here."),
      steps: [
        { id: "presentation", to: web("presentation"), eyes: "kim", name: say("Din presentation före mötet", "Your presentation before the meeting"), what: say("Det en möjlig säljare får av dig.", "What a possible seller gets from you.") },
        { id: "forsaljning", to: web("forsaljning"), eyes: "kim", name: say("Försäljningen", "The sale"), what: say("Tidslinjen, bilder och text att godkänna, intresset och köparkön.", "The timeline, pictures and text to approve, the interest and the waiting buyers.") },
        { id: "vardeboken", to: web("vardeboken"), eyes: "kim", name: say("Värdeboken", "The home book"), what: say("Lägg in ett kvitto och en påminnelse.", "Add a receipt and a reminder.") },
        { id: "konto", to: web("konto"), eyes: "kim", name: say("Kontot", "The account"), what: say("Notiser, hämta sina uppgifter och ta bort allt.", "Notices, fetching one's data and removing everything.") },
      ],
    },
    {
      id: "visning",
      title: say("Som gäst på en visning", "As a guest at a viewing"),
      about: say("Den som skannar koden i hallen.", "Whoever scans the code in the hall."),
      steps: [{ id: "hallen", to: web(`nyckel-${o.viewing}`), eyes: "", name: say("Skanna koden", "Scan the code"), what: say("Skriv ett påhittat namn och kom rakt in i bostaden.", "Write a made-up name and come straight into the home.") }],
    },
    {
      id: "studion",
      title: say("Din Studio", "Your Studio"),
      about: say("Ändra vad du vill. Det syns i portalen här, men aldrig hos Mäklarringen.", "Change what you like. It shows in the portal here, but never at Mäklarringen."),
      steps: [
        { id: "att-gora", to: studio(locale), eyes: "adam", name: say("Studions första sida", "The Studio's first page"), what: say("Snabbval, dagen, bostäderna och kunderna som väntar på svar. Sök i allt med förstoringsglaset eller Ctrl+K.", "Shortcuts, the day, the homes and the clients waiting for an answer. Search everything with the magnifying glass or Ctrl+K."), fresh: true },
        { id: "morgon", to: studio(locale, "morgon"), eyes: "adam", name: say("Morgonbrevet", "The morning letter"), what: say("Dagens visningar och vilka du bör höra av dig till.", "Today's viewings and whom to contact.") },
        { id: "objekt", to: studio(locale, `hem-${o.home.id}`), eyes: "adam", name: say(`${o.home.address} i Studion`, `${o.home.address} in the Studio`), what: say("Fakta, dina egna texter, bilder och godkännanden.", "Facts, your own texts, pictures and approvals.") },
        { id: "bilder", to: studio(locale, `hem-${o.home.id}.pictures`), eyes: "adam", name: say("Bildredigeraren", "The picture editor"), what: say("Öppna en bild. Bläddra i remsan, prova stilarna Klar, Varm, Sval och Mjuk, zooma och gå vidare med Spara och nästa.", "Open a picture. Leaf through the strip, try the looks Clear, Warm, Cool and Soft, zoom in and go on with Save and next."), fresh: true },
        { id: "regi", to: studio(locale, `regi-${o.other.id}`), eyes: "adam", name: say("Regissören", "The director"), what: say(`Ordning, ljus och rörelse för ${o.other.address}.`, `Order, light and motion for ${o.other.address}.`) },
        { id: "text", to: studio(locale, `text-${o.other.id}`), eyes: "adam", name: say("Textverkstaden", "The text workshop"), what: say("Markerar det som saknar källa.", "Marks what has no source.") },
        { id: "film", to: studio(locale, `film-${o.other.id}`), eyes: "adam", name: say("Filmverkstaden", "The film workshop"), what: say("Gör en kort film av bilderna, stående eller liggande.", "Makes a short film of the pictures, upright or wide.") },
        { id: "inlagg", to: studio(locale, `inlagg-${o.home.id}`), eyes: "adam", name: say("Inlägg och skyltar", "Posts and signs"), what: say("Färdiga bilder och text till Instagram och Facebook, och en skylt med kod för fönstret.", "Ready pictures and words for Instagram and Facebook, and a sign with a code for the window."), fresh: true },
        { id: "kunder", to: studio(locale, "kunder"), eyes: "adam", name: say("Kunderna", "The clients"), what: say("Bjud in en påhittad kund och se kundkortet.", "Invite a made-up client and see their card.") },
        { id: "intag", to: studio(locale, "intag-nytt"), eyes: "adam", name: say("Ny presentation", "A new presentation"), what: say("Ta gärna tid. Målet är under tio minuter.", "Time it if you can. The goal is under ten minutes.") },
        { id: "visningar", to: studio(locale, "visningar"), eyes: "adam", name: say("Visningsläget", "Viewing mode"), what: say("Incheckning, anteckningar och uppföljning.", "Checking in, notes and following up.") },
        { id: "mer", to: studio(locale, "mer"), eyes: "adam", name: say("Resten av Studion", "The rest of the Studio"), what: say("Så går det, din profil, kunskapen och reglerna.", "How it goes, your profile, the knowledge and the rules.") },
      ],
    },
    {
      id: "appen",
      title: say("Appen", "The app"),
      about: say("Öppna den helst på mobilen. Kameran, notiserna och widgeten finns bara i en riktig telefon.", "Best opened on a phone. The camera, the notices and the widget are only on a real one."),
      steps: [
        { id: "app-besokare", to: "../app/", name: say("Som besökare", "As a visitor"), what: say("Bostäderna, sparade, guiden, kalkylerna och inställningarna.", "The homes, saved ones, the guide, the calculators and the settings."), fresh: true },
        { id: "app-kim", to: "../app/#kim", name: say("Som Kim", "As Kim"), what: say("Rummet, visningspasset, försäljningen och Värdeboken.", "The room, the viewing pass, the sale and the home book.") },
        { id: "app-visning", to: "../app/#visning", name: say("Som gäst på en visning", "As a guest at a viewing"), what: say("Från koden i hallen till bostaden.", "From the code in the hall to the home.") },
      ],
    },
  ];
}

export const words = {
  sv: {
    title: "Gå igenom allt",
    lead: "Webben, Studion och appen i samma testversion. Öppna en punkt, kom tillbaka hit och bocka av den.",
    safe: "Bostäderna är dina riktiga. Kunderna är påhittade, och det du gör stannar i den här webbläsaren.",
    done: (n: number, all: number) => `${n} av ${all} klara`,
    seen: (name: string) => `${name} är genomgången`,
    note: "Vad vill du ändra?",
    copy: "Kopiera alla anteckningar",
    copied: "Kopierat. Klistra in det i chatten.",
    empty: "Du har inte skrivit något än.",
    notCopied: "Det gick inte att kopiera. Markera texten själv.",
    afterTitle: "Bra att veta",
    fresh: "Nytt",
    after: [
      "Prova ljust och mörkt läge och engelska på varje sida. Knapparna finns överst.",
      "I raden överst i portalen väljer du vems ögon du ser den med. Där finns också vägen tillbaka hit.",
      "Nycklar och QR-koder som du skapar i Studion fungerar bara i den här webbläsaren. Mejl och sms skickas inte.",
      "Frågorna om dina egna annonser finns bara i den privata testlänken, inte här.",
      "Sidan är öppen för alla, men det du skriver och ändrar ser bara du. Lägg ändå bara in påhittade kunder.",
    ],
    costs: "Kostnadsöversikten",
    restart: "Börja om",
    restartAsk: "Allt du har ändrat i testversionen tas bort, även bockarna och anteckningarna här. Bostäderna och Kim läggs tillbaka som från början.",
    restartYes: "Ta bort och börja om",
    no: "Avbryt",
    other: "English",
    light: "Ljust läge",
    dark: "Mörkt läge",
  },
  en: {
    title: "Go through everything",
    lead: "The website, the Studio and the app in one version to try. Open an item, come back here and tick it off.",
    safe: "The homes are your real ones. The clients are made up, and what you do stays in this browser.",
    done: (n: number, all: number) => `${n} of ${all} done`,
    seen: (name: string) => `${name} has been gone through`,
    note: "What would you like to change?",
    copy: "Copy all notes",
    copied: "Copied. Paste it into the chat.",
    empty: "You have not written anything yet.",
    notCopied: "It could not be copied. Select the text yourself.",
    afterTitle: "Good to know",
    fresh: "New",
    after: [
      "Try light and dark and Swedish on every page. The buttons are at the top.",
      "In the row at the top of the portal you choose whose eyes you see it with. The way back here is there too.",
      "Keys and QR codes that you make in the Studio only work in this browser. No e-mails or texts are sent.",
      "The questions about your own listings are only in the private test link, not here.",
      "The page is open to everyone, but only you see what you write and change. Still, only add made-up clients.",
    ],
    costs: "The cost overview",
    restart: "Start over",
    restartAsk: "Everything you have changed in this version is removed, and so are the ticks and notes here. The homes and Kim are put back as they were.",
    restartYes: "Remove and start over",
    no: "Cancel",
    other: "Svenska",
    light: "Light mode",
    dark: "Dark mode",
  },
} as const;
