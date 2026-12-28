import { FACTS, FACT_KEYS, readFact, type FactKey, type FactValues } from "../listings/facts";

export interface FileRow {
  /** The line in the file, as a spreadsheet counts it. */
  line: number;
  facts: FactValues;
  problems: { column: string; value: string }[];
}

export interface FileResult {
  rows: FileRow[];
  /** Headings nobody recognises. They are named, never guessed at. */
  unknown: string[];
  /** Without this heading the file is not a list of homes. */
  missingAddress: boolean;
}

/** The headings of the file, in the order of the form. */
export const FILE_COLUMNS = FACT_KEYS.map((k) => FACTS[k].column);
const byColumn = new Map(FACT_KEYS.map((k) => [FACTS[k].column.toLocaleLowerCase("sv"), k]));

/** An empty file to fill in. Semicolons and a mark for UTF-8 make Swedish Excel open it right. */
export const fileTemplate = () => `\uFEFF${FILE_COLUMNS.join(";")}\r\n`;

/** Older Excel files are not UTF-8. A character that cannot be read gives it away. */
export function decodeFile(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function cells(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0]!;
  const mark = [";", "\t", ","].map((m) => [m, first.split(m).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === "\n") {
      rows.at(-1)!.push(cell.replace(/\r$/, ""));
      cell = "";
      if (c === "\n") rows.push([]);
    } else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

export function readHomesFile(text: string): FileResult {
  const [head = [], ...body] = cells(text.replace(/^\uFEFF/, ""));
  const keys = head.map((h) => byColumn.get(h.trim().toLocaleLowerCase("sv")));
  const unknown = head.filter((h, i) => h.trim() && !keys[i]).map((h) => h.trim());
  if (!keys.includes("address")) return { rows: [], unknown, missingAddress: true };
  const rows = body.flatMap((row, i): FileRow[] => {
    if (!row.some((c) => c.trim())) return [];
    const facts: FactValues = {};
    const problems: FileRow["problems"] = [];
    row.forEach((value, c) => {
      const key: FactKey | undefined = keys[c];
      if (!key) return;
      try {
        const fact = readFact(key, value);
        if (fact !== undefined) facts[key] = fact;
      } catch {
        problems.push({ column: FACTS[key].column, value: value.trim() });
      }
    });
    if (!facts.address) problems.push({ column: FACTS.address.column, value: "" });
    return [{ line: i + 2, facts, problems }];
  });
  return { rows, unknown, missingAddress: false };
}
