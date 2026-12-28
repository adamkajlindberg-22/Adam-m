import { factOf, FACT_KEYS, FACTS, writeFact } from "../listings/facts";
import { AREA_NAMES } from "../areas/near";
import { areaFacts, SALES, type Ground } from "./ground";
import { checkText, sentencesOf, type Checked } from "./check";

/** What may be said about the home, as plain lines. This is all that a model gets to write from. */
export function factSheet(g: Ground): string {
  const { home, report, area } = g;
  const km = (n: number) => `${n.toFixed(1).replace(".", ",")} km fågelvägen`;
  const y = report?.years[0];
  return [
    "UPPGIFTER",
    ...FACT_KEYS.filter((k) => !SALES.includes(k)).flatMap((k) => (factOf(home, k) === undefined ? [] : [`${FACTS[k].column}: ${writeFact(k, factOf(home, k)!)}`])),
    ...(home.association?.sharedSpaces ? [`Gemensamma utrymmen: ${home.association.sharedSpaces}`] : []),
    "",
    "RUM, I DEN ORDNING MAN GÅR",
    ...home.walk.map((r) => r.label),
    "",
    "SYNS PÅ BILDERNA",
    ...[...new Set(g.seen.map((s) => s.text))],
    ...(y ? ["", `ÅRSREDOVISNINGEN ${y.year}`, ...(y.debtPerOwnedArea ? [`Lån: ${y.debtPerOwnedArea} kr per kvadratmeter upplåten med bostadsrätt`] : []), ...(y.savingPerArea ? [`Sparande: ${y.savingPerArea} kr per kvadratmeter`] : [])] : []),
    "",
    "I NÄRHETEN",
    ...g.stations.slice(0, 3).map((s) => `${s.kind === "train" ? "Tågstation" : "Brygga"} ${s.name}: ${km(s.km)}`),
    ...g.schools.slice(0, 4).map((s) => `${s.name}${s.years ? ` (${s.years})` : ""}: ${km(s.km)}`),
    ...(area ? areaFacts(area).metrics.filter((m) => m.key === "population").map((m) => `Invånare i ${AREA_NAMES[area]} ${m.period}, enligt SCB: ${m.value}`) : []),
  ].join("\n");
}

/** Whether a sentence may be left in a draft that Adam has not read yet. What only needs his word stays and is marked. */
const stays = (c: Checked) => !c.claims.some((x) => x.state === "against" || x.why === "figure" || x.why === "time");
/**
 * Goes through a draft from a model before anyone sees it. A sentence that a fact speaks against, or whose figure stands nowhere, is taken out in both languages.
 */
export function cleanDraft(draft: { sv: string; en: string }, g: Ground): { sv: string; en: string; removed: number } {
  const [sv, en] = [draft.sv.trim().split(/\n{2,}/), draft.en.trim().split(/\n{2,}/)];
  let removed = 0;
  const kept = sv.map((paragraph, i) => {
    const checked = checkText(paragraph, g);
    const english = sentencesOf(en[i] ?? "").map((x) => x.sentence);
    const whole = english.length === checked.length;
    const gone = checked.filter((c) => !stays(c)).length;
    removed += gone;
    return { sv: checked.filter(stays).map((c) => c.sentence).join(" "), en: whole ? english.filter((_, n) => stays(checked[n]!)).join(" ") : gone ? "" : (en[i] ?? "") };
  });
  const left = kept.filter((p) => p.sv);
  // Half an English text would be taken for the whole.
  return { sv: left.map((p) => p.sv).join("\n\n"), en: left.every((p) => p.en) ? left.map((p) => p.en).join("\n\n") : "", removed };
}

const tidy = (t: string) => t.replace(/[ \t]{2,}/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
/** Takes a sentence out of a text, and its English with it when the two languages are divided alike. Otherwise the English is left for Adam. */
export function without(sv: string, en: string, at: [number, number]): { sv: string; en: string } {
  const split = (t: string) => sentencesOf(t);
  const gap = (t: string) => t.trim().split(/\n+/).length;
  const [all, other] = [split(sv), split(en)];
  const n = all.findIndex((s) => s.at[0] === at[0]);
  const twin = all.length === other.length && gap(sv) === gap(en) ? other[n] : undefined;
  return { sv: tidy(sv.slice(0, at[0]) + sv.slice(at[1])), en: twin ? tidy(en.slice(0, twin.at[0]) + en.slice(twin.at[1])) : en };
}
