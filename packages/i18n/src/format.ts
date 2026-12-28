import type { Locale } from "./index";

const TZ = "Europe/Stockholm";
const nbsp = (s: string) => s.replace(/[\s\u202f]/g, "\u00a0");

function make(locale: Locale) {
  const sv = locale === "sv";
  const tag = sv ? "sv-SE" : "en-GB";
  const whole = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });
  const oneDecimal = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 });
  const date = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(tag, { timeZone: TZ, ...options });
    return (d: Date) => f.format(d);
  };
  const clock = date({ hour: "2-digit", minute: "2-digit" });
  const money = (n: number) => nbsp(sv ? `${whole.format(n)} kr` : `SEK ${whole.format(n)}`);
  return {
    number: (n: number) => nbsp(whole.format(n)),
    decimal: (n: number) => nbsp(oneDecimal.format(n)),
    money,
    perMonth: (n: number) => (sv ? `${money(n)}/mån` : nbsp(`${money(n)}/month`)),
    perYear: (n: number) => (sv ? `${money(n)}/år` : nbsp(`${money(n)}/year`)),
    percent: (share: number, digits = 0) => nbsp(`${new Intl.NumberFormat(tag, { maximumFractionDigits: digits }).format(share * 100)}${sv ? " " : ""}%`),
    time: (d: Date) => (sv ? clock(d).replace(":", ".") : clock(d)),
    day: date({ weekday: "long", day: "numeric", month: "long" }),
    dayOfYear: date({ day: "numeric", month: "long" }),
    date: date({ day: "numeric", month: "long", year: "numeric" }),
  };
}

export type Format = ReturnType<typeof make>;
export const formats: Record<Locale, Format> = { sv: make("sv"), en: make("en") };
