/** Every figure in an answer must stand in a source. This reads the figures out of a text, however they are written. */
const SCALE: [RegExp, number][] = [
  [/^\s*(?:miljon(?:er)?|milj\b|mkr|mnkr|mn|million|m\b)/i, 1e6],
  [/^\s*(?:miljard(?:er)?|mdkr|billion)/i, 1e9],
  [/^\s*(?:tusen|tkr|ksek|thousand|k\b)/i, 1e3],
];
const WORDS: Record<string, number> = {
  elva: 11, tolv: 12, tretton: 13, fjorton: 14, femton: 15, sexton: 16, sjutton: 17, arton: 18, nitton: 19, tjugo: 20, tjugofem: 25, trettio: 30, fyrtio: 40, femtio: 50, sextio: 60, sjuttio: 70, åttio: 80, nittio: 90, hundra: 100,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};
const SMALL: Record<string, number> = { en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const UNIT = String.raw`\s+(?:procent|percent|miljon|million|tusen|thousand|krona|kronor|kr\b)`;

export interface Figure {
  value: number;
  /** As it stands, with how finely it is given, so that a rounded figure can be known again. */
  step: number;
  at: number;
  /** Said in the text itself. Most tables leave it out. */
  unit?: "money" | "share";
}
const unitAt = (t: string, from: number, to: number): Pick<Figure, "unit"> => {
  const after = t.slice(to, to + 24).toLowerCase();
  if (/^\s*(?:%|procent|percent|per cent)/.test(after)) return { unit: "share" };
  if (/^\s*(?:miljon(?:er)?|mkr|mnkr|million|tusen|tkr|thousand)?\s*(?:kr\b|kronor|krona|sek\b)/.test(after) || /^\s*(?:tkr|mkr|mnkr)\b/.test(after) || /sek\s?$/i.test(t.slice(Math.max(0, from - 4), from))) return { unit: "money" };
  return {};
};
export function figuresIn(text: string): Figure[] {
  const t = text.replace(/[\u00a0\u202f\u2009]/g, " ");
  const found: Figure[] = [];
  // 3 995 000, 3,995,000, 3.995.000, 2,86 and 2.86. A mark such as [1] is not a figure.
  for (const m of t.matchAll(/(?<![\w[])(?:\d{1,3}(?: \d{3})+|\d{1,3}(?:,\d{3})+(?!\d)|\d{1,3}(?:\.\d{3})+(?!\d)|\d+)(?:[.,]\d+)?(?!\])/g)) {
    const raw = m[0];
    // The sign between thousands is the same all the way, and the one before decimals is another.
    const groups = /^\d{1,3}([ .,])\d{3}(?:\1\d{3})*((?!\1)[.,]\d+)?$/.exec(raw);
    const decimals = groups ? (groups[2] ?? "") : (/[.,]\d+$/.exec(raw)?.[0] ?? "");
    const whole = raw.slice(0, raw.length - decimals.length).replace(/[ .,]/g, "");
    const scale = SCALE.find(([re]) => re.test(t.slice(m.index + raw.length)))?.[1] ?? 1;
    const value = Number(`${whole}${decimals.replace(",", ".")}`) * scale;
    const zeros = decimals || !Number(whole) ? 0 : /0*$/.exec(whole)![0].length;
    found.push({ value, step: decimals ? scale * 10 ** -(decimals.length - 1) : scale * 10 ** zeros, at: m.index, ...unitAt(t, m.index, m.index + raw.length) });
  }
  for (const m of t.toLocaleLowerCase("sv").matchAll(/\p{L}+/gu)) {
    const word = m[0];
    const small = Object.hasOwn(SMALL, word) && new RegExp(`^${UNIT}`).test(t.slice(m.index + word.length).toLowerCase()) ? SMALL[word] : undefined;
    const value = Object.hasOwn(WORDS, word) ? WORDS[word] : small;
    if (value === undefined) continue;
    const scale = SCALE.find(([re]) => re.test(t.slice(m.index + word.length)))?.[1] ?? 1;
    found.push({ value: value * scale, step: scale, at: m.index, ...unitAt(t, m.index, m.index + word.length) });
  }
  return found;
}

/** Whether a figure stands in what is known, exactly or rounded to the figure's own fineness. */
export function isKnown(f: Figure, known: Figure[]): boolean {
  return known.some(({ value, unit }) => {
    if (f.unit && unit && f.unit !== unit) return false;
    // The 1 in a street address or a date is no proof of 1 krona.
    if (f.unit && !unit && Number.isInteger(value) && value <= 31) return false;
    if (Math.abs(value - f.value) < 1e-9 * Math.max(1, Math.abs(value))) return true;
    // One digit alone says too little to be a rounding of something: 3 is not 3 495 000.
    const digits = f.value / f.step;
    return digits >= 10 && Math.abs(value - f.value) <= f.step / 2 + 1e-9;
  });
}
export const unknownFigures = (text: string, known: Figure[]): Figure[] => figuresIn(text).filter((f) => !isKnown(f, known));

/** Amounts in kronor that someone has typed: "3 miljoner", "500 000", "500 tkr", "3,2 mkr". */
export function amountsIn(text: string): Figure[] {
  const millions = /\d\s*(?:milj|mkr|mnkr|million)/i.test(text);
  return figuresIn(text)
    .map((f) => {
      // "Köpt för 2 miljoner och säljer för 3": the last one is in millions as well.
      const bare = millions && f.value < 100 && !f.unit && /(?:för|till|på|for|to|at)\s+$/i.test(text.slice(0, f.at)) && /^[\d.,]+\s*(?:$|[?!]|och\b|and\b|men\b|but\b)/i.test(text.slice(f.at));
      const guess = millions && f.value < 100 && f.step < 1 && !f.unit && /(?:får|fick|nog|typ|ca|cirka|runt|kanske|around|about|get|got|maybe)\s+$/i.test(text.slice(0, f.at)) && !/^[\d.,]+\s*(?:%|procent|percent|kvm|m²|m2|år|rum|years?|rooms?|km)/i.test(text.slice(f.at));
      return bare || guess ? { ...f, value: f.value * 1e6, step: f.step * 1e6 } : f;
    })
    .filter((f) => f.value >= 10_000);
}
