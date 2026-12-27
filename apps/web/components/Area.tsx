import { format } from "@ljuset/i18n";

/**
 * "92 m²" with the raised two set in the text font. Neither Instrument Serif nor Instrument Sans
 * has the character ², and a fallback font would show.
 */
export function Area({ value }: { value: number }) {
  return (
    <span className="nowrap">
      {format.decimal(value)}&nbsp;m<sup>2</sup>
    </span>
  );
}
