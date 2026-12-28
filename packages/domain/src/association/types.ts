/** One page of a document, as text. */
export interface DocumentPage {
  page: number;
  text: string;
  /** Read from a picture of the page, so a figure can be misread. */
  scanned?: boolean;
  /** The same page read once more in another size. Only figures that come out alike both times are trusted. */
  again?: string;
}

/** The key figures that an association must state since 2023, and a few that most have stated for longer. */
export const FIGURES = ["feePerArea", "debtPerOwnedArea", "debtPerArea", "savingPerArea", "interestSensitivity", "energyPerArea", "feeShare", "averageInterest", "solidity", "turnover", "result"] as const;
export type FigureKey = (typeof FIGURES)[number];
export type YearFigures = { year: number } & Partial<Record<FigureKey, number>>;

/** What an annual report says, with the page where it says it. */
export interface AssociationReport {
  documentId: string;
  /** The last year that the report covers. */
  year: number;
  /** The page of the file with the overview. A reader opens the file, not the printed page numbers. */
  page: number;
  scanned?: boolean;
  /** Newest first. */
  years: YearFigures[];
}
