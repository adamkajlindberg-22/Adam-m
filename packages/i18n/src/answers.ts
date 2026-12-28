import type { Locale } from "./index";

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** The few words about pictures that the Studio needs before a workshop has been opened. */
const sv = {
  edit: "Redigera bilden",
  approval: {
    title: "Säljarens godkännande",
    text: "Säljaren ser bilderna så som de kommer att visas, med etiketter och original, och svarar i sin del av portalen.",
    noSeller: "Ingen säljare är kopplad till bostaden än.",
    invite: "Bjud in säljaren",
    ask: (n: number, who: string) => `Be ${who} titta på ${count(n, "bild", "bilder")}`,
    askAgain: (n: number, who: string) => `Be ${who} titta igen på ${count(n, "bild", "bilder")}`,
    sent: (d: string) => `Du frågade ${d}. Svaret har inte kommit än.`,
    yes: (who: string, d: string) => `${who} godkände bilderna ${d}.`,
    changes: (who: string, d: string) => `${who} vill ändra något, ${d}.`,
    since: (n: number) => (n === 1 ? "En bild är ny eller ändrad sedan du frågade." : `${n} bilder är nya eller ändrade sedan du frågade.`),
    waiting: (n: number) => (n === 1 ? "En ändrad bild väntar på säljaren och visas inte än." : `${n} ändrade bilder väntar på säljaren och visas inte än.`),
    brief: { sent: "Väntar på svar", yes: "Godkända", changes: "Säljaren vill ändra", since: "Ändrade efter svaret" },
    desk: { yes: (who: string, a: string) => `${who} har godkänt bilderna av ${a}`, changes: (who: string, a: string) => `${who} vill ändra i bilderna av ${a}` },
    show: (n: number) => (n === 1 ? "Visa den godkända bilden" : `Visa de ${n} godkända bilderna`),
    seen: "Klart",
    words: "Det här svarade säljaren på",
  },
  outdated: { title: "Bilden är utbytt hos Mäklarringen", text: "Din ändring gjordes på den gamla bilden och visas därför inte längre. Öppna bilden och gör om ändringen.", open: "Öppna bilden" },
};
export type AnswerWords = typeof sv;

const en: AnswerWords = {
  edit: "Edit the picture",
  approval: {
    title: "The seller's approval",
    text: "The seller sees the pictures as they will be shown, with labels and originals, and answers in their part of the portal.",
    noSeller: "No seller is connected to the home yet.",
    invite: "Invite the seller",
    ask: (n, who) => `Ask ${who} to look at ${count(n, "picture", "pictures")}`,
    askAgain: (n, who) => `Ask ${who} to look at ${count(n, "picture", "pictures")} again`,
    sent: (d) => `You asked on ${d}. No answer yet.`,
    yes: (who, d) => `${who} approved the pictures on ${d}.`,
    changes: (who, d) => `${who} wants something changed, ${d}.`,
    since: (n) => (n === 1 ? "One picture is new or changed since you asked." : `${n} pictures are new or changed since you asked.`),
    waiting: (n) => (n === 1 ? "One altered picture is waiting for the seller and is not shown yet." : `${n} altered pictures are waiting for the seller and are not shown yet.`),
    brief: { sent: "Waiting for an answer", yes: "Approved", changes: "The seller wants changes", since: "Changed after the answer" },
    desk: { yes: (who, a) => `${who} has approved the pictures of ${a}`, changes: (who, a) => `${who} wants changes in the pictures of ${a}` },
    show: (n) => (n === 1 ? "Show the approved picture" : `Show the ${n} approved pictures`),
    seen: "Done",
    words: "This is what the seller answered",
  },
  outdated: { title: "The picture has been replaced at Mäklarringen", text: "Your change was made on the old picture and is therefore no longer shown. Open the picture and make the change again.", open: "Open the picture" },
};

export const answerTexts = (locale: Locale): AnswerWords => (locale === "sv" ? sv : en);
