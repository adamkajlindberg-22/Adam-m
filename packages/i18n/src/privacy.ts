import type { Locale } from "./index";

/** What the portal does with what it is told. Every sentence says something the code really does. */
const sv = {
  title: "Så hanteras dina uppgifter",
  /** Taken away when Adam and Mäklarringen have decided. */
  draft: "Det här är ett utkast. Innan riktiga kunder bjuds in bestämmer Adam och Mäklarringen vem som ansvarar för uppgifterna och hur länge de sparas.",
  parts: [
    { title: "Det vi sparar", text: ["Det du själv skriver: namn, e-post, telefon, språk och hur du vill bli kontaktad.", "Det du gör i portalen: bostäder du sparar, bevakningar, visningar du anmäler dig till eller besöker, dina svar efter visningen och dina frågor.", "Det du lägger in för egen del: anteckningar och bilder från visningar, samtal med portalen och Värdeboken med kvitton."] },
    { title: "Varför", text: ["För att visa rätt bostäder, hålla ordning på dina visningar och låta Adam svara dig. Uppgifterna säljs aldrig och används inte för annonser från andra. Nyheter får du bara om du har kryssat för det."] },
    { title: "Vem som ser vad", text: ["Adam ser dina kontaktuppgifter, dina visningar, dina bevakningar, dina frågor och det du skriver till honom.", "Bara du ser dina anteckningar och bilder från visningar, och vilka bostäder du har sparat. Samtal med portalen och innehållet i Värdeboken ser Adam bara om du själv delar dem, och kvitton och belopp aldrig.", "Den som säljer ser hur många som är intresserade, aldrig vilka de är."] },
    { title: "AI", text: ["En AI läser dina frågor bara om du har sagt ja. Då skickas frågan, samtalet och de källor som behövs till Anthropic utanför EU och sparas där i upp till 30 dagar. Ditt namn och dina kontaktuppgifter skickas inte. Du kan ändra dig när som helst under Konto."] },
    { title: "I appen", text: ["Kameran används för att läsa koder och ta de bilder du själv väljer att spara. Platsen där en bild togs följer inte med.", "Säger du ja till notiser får portalen en adress till din telefon. Notiserna går genom Apple eller Google och säger aldrig vilken bostad det gäller.", "Bostäder du sparar och visningar du är anmäld till finns i telefonen, så att de går att se utan täckning. De tas bort när du loggar ut."] },
    { title: "Hur länge", text: ["Du kan hämta allt vi har om dig och radera ditt konto när du vill, både på webben och i appen. Då tas allt bort direkt. Har du sålt genom Adam sparas dina skriftliga godkännanden, eftersom han måste kunna visa dem."] },
    { title: "Cookies och mätning", text: ["Portalen har bara de kakor som behövs för att du ska vara inloggad, och inga för mätning eller annonser. Hur många gånger en bostad visas räknas utan att vi vet vem som tittar."] },
    { title: "Frågor eller klagomål", text: ["Hör av dig till Adam Lindberg, Mäklarringen Täby. Du kan också klaga hos Integritetsskyddsmyndigheten."] },
  ],
};
export type PrivacyWords = typeof sv;

const en: PrivacyWords = {
  title: "How your details are handled",
  draft: "This is a draft. Before real clients are invited, Adam and Mäklarringen decide who is responsible for the details and how long they are kept.",
  parts: [
    { title: "What we keep", text: ["What you write yourself: name, e-mail, telephone, language and how you want to be contacted.", "What you do in the portal: homes you save, searches, viewings you sign up for or visit, your answers after a viewing and your questions.", "What you add for your own use: notes and pictures from viewings, talks with the portal and the Home Book with its receipts."] },
    { title: "Why", text: ["To show the right homes, keep your viewings in order and let Adam answer you. The details are never sold or used for other people’s advertising. You get news only if you have ticked the box for it."] },
    { title: "Who sees what", text: ["Adam sees your contact details, your viewings, your searches, your questions and what you write to him.", "Only you see your notes and pictures from viewings, and which homes you have saved. Adam sees talks with the portal and the contents of the Home Book only if you share them, and never receipts or amounts.", "A seller sees how many are interested, never who they are."] },
    { title: "AI", text: ["An AI reads your questions only if you have said yes. The question, the talk and the sources needed are then sent to Anthropic outside the EU and kept there for up to 30 days. Your name and contact details are not sent. You can change your mind at any time under Account."] },
    { title: "In the app", text: ["The camera is used to read codes and to take the pictures you choose to keep. Where a picture was taken is not included.", "If you say yes to notifications, the portal is given an address to your phone. They pass through Apple or Google and never say which home they are about.", "Homes you save and viewings you signed up for are kept on your phone, so that you can see them without signal. They are removed when you sign out."] },
    { title: "For how long", text: ["You can download everything we have about you and delete your account whenever you like, on the web and in the app. Everything is then removed at once. If you have sold through Adam, your written approvals are kept, because he must be able to show them."] },
    { title: "Cookies and measuring", text: ["The portal has only the cookies needed to keep you signed in, and none for measuring or advertising. How many times a home is shown is counted without knowing who is looking."] },
    { title: "Questions or complaints", text: ["Contact Adam Lindberg, Mäklarringen Täby. You can also complain to the Swedish Authority for Privacy Protection (IMY)."] },
  ],
};
const all: Record<Locale, PrivacyWords> = { sv, en };
export const privacyTexts = (locale: Locale): PrivacyWords => all[locale];
