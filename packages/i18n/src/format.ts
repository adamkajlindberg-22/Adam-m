const sv = "sv-SE";
const TZ = "Europe/Stockholm";
const whole = new Intl.NumberFormat(sv, { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat(sv, { maximumFractionDigits: 1 });
const nbsp = (s: string) => s.replace(/[\s\u202f]/g, "\u00a0");

export const format = {
  number: (n: number) => nbsp(whole.format(n)),
  decimal: (n: number) => nbsp(oneDecimal.format(n)),
  money: (n: number) => nbsp(`${whole.format(n)} kr`),
  perMonth: (n: number) => nbsp(`${whole.format(n)} kr/mån`),
  perYear: (n: number) => nbsp(`${whole.format(n)} kr/år`),
  area: (n: number) => nbsp(`${oneDecimal.format(n)} m²`),
  percent: (share: number, digits = 0) => nbsp(`${new Intl.NumberFormat(sv, { maximumFractionDigits: digits }).format(share * 100)} %`),
  time: (d: Date) => new Intl.DateTimeFormat(sv, { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(d).replace(":", "."),
  day: (d: Date) => new Intl.DateTimeFormat(sv, { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(d),
  date: (d: Date) => new Intl.DateTimeFormat(sv, { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(d),
};
