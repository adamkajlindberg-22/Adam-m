import { en } from "./en";
import { formats, type Format } from "./format";
import { sv, type Dictionary } from "./sv";

export type Locale = "sv" | "en";
export const LOCALES: Locale[] = ["sv", "en"];
export const isLocale = (v: string | undefined): v is Locale => (LOCALES as (string | undefined)[]).includes(v);
export const otherLocale = (l: Locale): Locale => (l === "sv" ? "en" : "sv");

const dictionaries: Record<Locale, Dictionary> = { sv, en };

/** Words and number formats for one language. */
export const texts = (locale: Locale): { say: Dictionary; format: Format } => ({ say: dictionaries[locale], format: formats[locale] });
export type { Dictionary, Format };
