import type { AssociationReview } from "@ljuset/domain";
import { texts, type Locale } from "@ljuset/i18n";

/** Swedish and English side by side, so that neither is forgotten. */
export function speech(locale: Locale) {
  const t = <T>(sv: T, en: T): T => (locale === "sv" ? sv : en);
  const { say, format: f } = texts(locale);
  const day = (iso: string) => f.date(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso));
  const month = (iso: string) => new Intl.DateTimeFormat(t("sv-SE", "en-GB"), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}-15T00:00:00Z`));
  const and = (all: string[]) => (all.length < 2 ? (all[0] ?? "") : `${all.slice(0, -1).join(", ")} ${t("och", "and")} ${all.at(-1)}`);
  /** Metres to the nearest fifty below a kilometre, otherwise kilometres with one decimal. */
  const far = (km: number) => (km < 0.95 ? `${Math.max(50, Math.round(km * 20) * 50)}\u00a0m` : `${f.decimal(km)}\u00a0km`);
  return { t, say, f, day, month, and, far, locale };
}
export type Speech = ReturnType<typeof speech>;

/** What to ask the board, with the reason from this very report. Shared by Föreningskollen and the concierge. */
export function boardQuestions(r: AssociationReview, { t, f }: Speech): { ask: string; why: string }[] {
  const { latest, report } = r;
  return r.questions.map((q) => {
    switch (q) {
      case "loans":
        return { ask: t("När ska föreningens lån förhandlas om, och till vilken ränta ligger de i dag?", "When are the association's loans up for renewal, and what interest do they carry today?"), why: t("Lån som snart ska bindas om kan ändra avgiften.", "Loans that are soon to be renewed can change the fee.") };
      case "fee":
        return {
          ask: t("Är någon avgiftshöjning beslutad eller planerad?", "Has a rise in the fee been decided or planned?"),
          why:
            r.feeTrend && Math.abs(r.feeTrend.share) >= 0.01
              ? t(`Årsavgiften per kvadratmeter har ${r.feeTrend.share > 0 ? "stigit" : "sjunkit"} med ${f.percent(Math.abs(r.feeTrend.share))} mellan ${r.feeTrend.from} och ${r.feeTrend.to}.`, `The yearly fee per square metre has ${r.feeTrend.share > 0 ? "risen" : "fallen"} by ${f.percent(Math.abs(r.feeTrend.share))} between ${r.feeTrend.from} and ${r.feeTrend.to}.`)
              : t("Årsredovisningen visar det som varit, inte det som kommer.", "The annual report shows what has been, not what is to come."),
        };
      case "maintenance":
        return { ask: t("Finns en underhållsplan, och vad är det nästa stora som ska göras?", "Is there a maintenance plan, and what is the next large job?"), why: t("Tak, fönster, stammar och ventilation är de stora posterna.", "Roof, windows, pipes and ventilation are the large items.") };
      case "loss":
        return { ask: t("Vad beror underskottet på, och hur ser kassaflödet ut?", "What lies behind the loss, and what does the cash flow look like?"), why: t(`Resultatet ${latest.year} var ${f.money(latest.result!)}. Ett underskott som bara är avskrivningar är vanligt, men kontrollera att pengarna räcker till underhåll.`, `The result for ${latest.year} was ${f.money(latest.result!)}. A loss that is only depreciation is common, but check that the money covers maintenance.`) };
      case "saving":
        return { ask: t("Räcker sparandet till det planerade underhållet?", "Does the saving cover the planned maintenance?"), why: t(`Sparandet var ${f.money(latest.savingPerArea!)} per kvadratmeter ${latest.year}.`, `The saving was ${f.money(latest.savingPerArea!)} per square metre in ${latest.year}.`) };
      case "old-report":
        return { ask: t("Finns en nyare årsredovisning?", "Is there a newer annual report?"), why: t(`Den som ligger här gäller ${report.year}.`, `The one here is for ${report.year}.`) };
      case "non-genuine":
        return { ask: t("Hur har de som bor här beskattats de senaste åren?", "How have those who live here been taxed in recent years?"), why: t("Föreningen är oäkta, och då gäller andra skatteregler både medan du bor och när du säljer.", "The association is what Sweden calls non-genuine, so other tax rules hold both while you live here and when you sell.") };
      case "energy":
        return { ask: t("Varför har energikostnaden stigit?", "Why has the energy cost risen?"), why: t(`Den var ${f.money(latest.energyPerArea!)} per kvadratmeter ${latest.year}, mot ${f.money(report.years[1]!.energyPerArea!)} året före.`, `It was ${f.money(latest.energyPerArea!)} per square metre in ${latest.year}, against ${f.money(report.years[1]!.energyPerArea!)} the year before.`) };
      case "charging":
        return { ask: t("Finns det beslut om laddplatser, bredband eller annat som medlemmarna ska betala?", "Are there decisions on charging points, broadband or anything else that the members will pay for?"), why: t("Sådant syns sällan i avgiften förrän det är gjort.", "Such things seldom show in the fee until they are done.") };
    }
  });
}
