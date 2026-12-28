import type { Home } from "../portal/model";
import type { AssociationReport, FigureKey, YearFigures } from "./types";

/** What the figures of the association mean for one flat. Everything here is arithmetic on the report and the listing. */
export interface AssociationReview {
  report: AssociationReport;
  latest: YearFigures;
  /** The flat's part of the association's loans, by its living area. */
  shareOfDebt?: number;
  /** Price and share of the debt together, per square metre. The fair way to compare flats with different fees. */
  priceWithDebtPerArea?: number;
  /** How much the monthly fee would have to rise if the loans cost one percentage point more. */
  feeRise?: number;
  /** How the fee per square metre has moved since the first year in the report, as a share. */
  feeTrend?: { from: number; to: number; share: number };
  questions: BoardQuestion[];
}
/** Worth asking the board, with the reason in the report or in what the report leaves out. */
export type BoardQuestion = "loans" | "fee" | "maintenance" | "loss" | "saving" | "old-report" | "non-genuine" | "energy" | "charging";

export function reviewAssociation(home: Home, report: AssociationReport, today: string): AssociationReview {
  const latest = report.years[0]!;
  const area = home.livingArea;
  const debt = latest.debtPerOwnedArea ?? latest.debtPerArea;
  const shareOfDebt = debt !== undefined && area ? debt * area : undefined;
  const feeRise = latest.interestSensitivity !== undefined && home.monthlyFee ? (home.monthlyFee * latest.interestSensitivity) / 100 : undefined;
  const known = report.years.filter((y): y is YearFigures & { feePerArea: number } => y.feePerArea !== undefined);
  // A first year that was only a few months long would make every later fee look like a jump.
  const first = known.filter((y) => y.feePerArea > known[0]!.feePerArea * 0.45).at(-1);
  const rising = known.length > 1 && first && first !== known[0] ? { from: first.year, to: known[0]!.year, share: known[0]!.feePerArea / first.feePerArea - 1 } : undefined;
  const age = Number(today.slice(0, 4)) + Number(today.slice(5, 7)) / 12 - (report.year + 1);
  const questions: BoardQuestion[] = [
    ...(age > 1.5 ? (["old-report"] as const) : []),
    ...(home.association?.taxStatus === "non-genuine" ? (["non-genuine"] as const) : []),
    ...(debt ? (["loans"] as const) : []),
    "fee",
    "maintenance",
    ...(latest.result !== undefined && latest.result < 0 ? (["loss"] as const) : []),
    ...(latest.savingPerArea !== undefined ? (["saving"] as const) : []),
    ...(changed(report, "energyPerArea", 0.15) ? (["energy"] as const) : []),
    "charging",
  ];
  return {
    report,
    latest,
    ...(shareOfDebt !== undefined ? { shareOfDebt } : {}),
    ...(shareOfDebt !== undefined && home.price && area ? { priceWithDebtPerArea: (home.price + shareOfDebt) / area } : {}),
    ...(feeRise !== undefined ? { feeRise } : {}),
    ...(rising ? { feeTrend: rising } : {}),
    questions,
  };
}
const changed = ({ years }: AssociationReport, key: FigureKey, by: number) => {
  const [a, b] = [years[0]?.[key], years[1]?.[key]];
  return a !== undefined && b !== undefined && b > 0 && a / b - 1 > by;
};
