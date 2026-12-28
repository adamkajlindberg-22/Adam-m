import type { AssociationReport, DocumentPage, FigureKey, YearFigures } from "./types";

/** Which row is which, in the order they are tried. Associations word them differently, and the order tells near names apart. */
const ROWS: [FigureKey, RegExp][] = [
  ["feeShare", /^(års)?avg?ifte?r?n?a?s?\s+andel|^årsavg\S*\s+andel|andel.*rörelseintäkt/],
  ["interestSensitivity", /^räntekänslighet/],
  ["savingPerArea", /^sparande.*(kvm|m2|m²)/],
  ["energyPerArea", /^energikostnad.*(kvm|m2|m²)/],
  ["debtPerOwnedArea", /^(skuldsättning|lån)\b.*(kvm|m2|m²).*(uppl|bostadsrätt|brf|bostadsyta)/],
  ["debtPerArea", /^skuldsättning.*(kvm|m2|m²)/],
  ["feePerArea", /^årsavgift.*(kvm|m2|m²)/],
  ["averageInterest", /^(snittränta|genomsnittlig (skuld)?ränta)/],
  ["solidity", /^soliditet/],
  ["turnover", /^nettoomsättning/],
  ["result", /^resultat efter fin/],
];
/** What a figure can reasonably be. A value outside was misread, or belongs to another row. */
const RANGE: Partial<Record<FigureKey, [number, number]>> = { feePerArea: [50, 4000], debtPerOwnedArea: [0, 80_000], debtPerArea: [0, 80_000], savingPerArea: [-3000, 3000], interestSensitivity: [0, 100], energyPerArea: [0, 1500], feeShare: [1, 100], averageInterest: [0, 15], solidity: [-100, 100] };

export const OVERVIEW = /fler\s?årsöversikt|nyckeltal/i;
const VALUE = /^(?:-|[-−]?\d{1,3}(?:[ .]\d{3})+|[-−]?\d+(?:[.,]\d+)?)\s*%?$/;
const number = (cell: string): number | undefined => {
  const plain = cell.replace(/[%\s]/g, "").replace("−", "-");
  if (plain === "-") return undefined;
  return Number(/^-?\d{1,3}(\.\d{3})+$/.test(plain) ? plain.replace(/\./g, "") : plain.replace(",", "."));
};

interface Line {
  label: string;
  cells: string[];
}
/** The words to the left and the figures to the right. Wide gaps part the columns. */
function split(line: string): Line {
  const parts = line.trim().split(/\s{2,}/);
  const cells: string[] = [];
  while (parts.length && VALUE.test(parts.at(-1)!.trim())) cells.unshift(parts.pop()!.trim());
  return { label: parts.join(" ").trim(), cells };
}
const yearsIn = (line: string): number[] => {
  const cells = line.trim().split(/\s{2,}/).map((c) => /^(?:20\d\d\s*[-–/]\s*)?(20[1-4]\d)$/.exec(c.trim())?.[1]).filter((y): y is string => !!y);
  return cells.length >= 2 ? cells.map(Number) : [];
};

/** Finds the overview over several years. The list of contents has the same heading but no figures under it. */
export function readReport(documentId: string, pages: DocumentPage[]): AssociationReport | undefined {
  for (const { page, text, scanned, again } of pages) {
    const found = readTable(text);
    if (!found) continue;
    if (!scanned) return { documentId, year: found[0]!.year, page, years: found };
    // The outer columns of a scan are often cut, so only the latest two years are used.
    const second = again ? readTable(again) : undefined;
    const years = found.slice(0, 2).map((y) => alike(y, second?.find((x) => x.year === y.year))).filter((y) => Object.keys(y).length > 1);
    if (years.length) return { documentId, year: years[0]!.year, page, scanned, years };
  }
  return undefined;
}
const alike = (a: YearFigures, b?: YearFigures): YearFigures => Object.fromEntries(Object.entries(a).filter(([k, v]) => b?.[k as FigureKey] === v)) as YearFigures;

function readTable(text: string): YearFigures[] | undefined {
  if (!OVERVIEW.test(text)) return undefined;
  const lines = text.split("\n").filter((l) => l.trim());
  const head = lines.findIndex((l) => yearsIn(l).length >= 2);
  if (head < 0) return undefined;
  const years = yearsIn(lines[head]!);
  const table: YearFigures[] = years.map((year) => ({ year }));
  const rows = lines.slice(head + 1).map(split);
  for (const [i, row] of rows.entries()) {
    if (row.cells.length < years.length) continue;
    const label = labelOf(rows, i);
    const key = ROWS.find(([, r]) => r.test(label))?.[0];
    // The first row that fits is the overview's own; the same words come back in the explanations below it.
    if (!key || table.some((y) => y[key] !== undefined)) continue;
    const thousands = /tkr|tusen/.test(label) ? 1000 : 1;
    for (const [n, cell] of row.cells.slice(-years.length).entries()) {
      const value = number(cell);
      const [low, high] = RANGE[key] ?? [-1e12, 1e12];
      if (value !== undefined && value * thousands >= low && value * thousands <= high) table[n]![key] = value * thousands;
    }
  }
  const found = table.filter((y) => Object.keys(y).length > 2).sort((a, b) => b.year - a.year);
  return found.some((y) => y.debtPerOwnedArea !== undefined || y.debtPerArea !== undefined || y.feePerArea !== undefined) ? found : undefined;
}

/** A long name is broken over two or three lines, with the figures beside any of them. */
function labelOf(rows: Line[], i: number): string {
  const only = (r?: Line) => (r && !r.cells.length ? r.label : "");
  const own = rows[i]!.label;
  const short = own.replace(/[^\p{L}]/gu, "").length < 4;
  const before = short ? only(rows[i - 1]) : "";
  const text = `${before} ${short ? "" : own} ${/[,)]$|(upplåten|andel av total(a|t)?|med)$/i.test(short ? before : own) || short ? only(rows[i + 1]) : ""}`;
  return text.replace(/\s+/g, " ").trim().toLocaleLowerCase("sv");
}
