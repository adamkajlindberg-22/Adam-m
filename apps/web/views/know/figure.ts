import type { Metric } from "@ljuset/domain/areas";
import type { Format, Locale } from "@ljuset/i18n";

/** A figure the way the language writes it. The unit is left out where the label already says it. */
export function figure(m: Metric, locale: Locale, format: Format): string {
  if (m.unit.en === "SEK") return format.money(m.value);
  const text = new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: m.value >= 1000 ? 0 : 2 }).format(m.value).replace(/\s/g, "\u00a0");
  if (m.unit.en === "percent") return locale === "sv" ? `${text}\u00a0%` : `${text}%`;
  return m.unit.en === "km²" ? `${text}\u00a0km²` : text;
}
export const isCrime = (m: Metric) => m.key.startsWith("reported_");
