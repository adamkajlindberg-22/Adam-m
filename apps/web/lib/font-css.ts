import { asset } from "./asset";

const LATIN = "U+20-7E,U+A0-A3,U+A5,U+A7-AB,U+AE-B0,U+B4,U+B6-B8,U+BA-BB,U+BF-FF,U+131,U+152-153,U+2C6,U+2DA,U+2DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122,U+2212";
const EXT = "U+100-107,U+10A-113,U+116-11B,U+11E-123,U+126-127,U+12A-12B,U+12E-130,U+132-133,U+136-137,U+139-148,U+14A-14D,U+150-151,U+154-17E,U+1CD-1CE,U+218-21B,U+1E80-1E85,U+1E9E,U+1EF2-1EF3";

const face = (family: string, file: string, weight: string, range: string) =>
  `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url(${asset(`fonts/${file}.woff2`)}) format("woff2");unicode-range:${range}}`;

export const PRELOAD_FONTS = [asset("fonts/serif-latin.woff2"), asset("fonts/sans-latin.woff2")];

/** Fallbacks are scaled to the same width as the real fonts, so nothing jumps when those arrive. */
export const fontCss =
  face("Instrument Serif", "serif-latin", "400", LATIN) +
  face("Instrument Serif", "serif-latin-ext", "400", EXT) +
  face("Instrument Sans", "sans-latin", "400 700", LATIN) +
  face("Instrument Sans", "sans-latin-ext", "400 700", EXT) +
  `@font-face{font-family:"Serif Fallback";src:local("Times New Roman"),local("Liberation Serif"),local("Noto Serif");size-adjust:85.0%;ascent-override:116.5%;descent-override:36.5%;line-gap-override:0%}` +
  `@font-face{font-family:"Sans Fallback";src:local("Arial"),local("Liberation Sans"),local("Roboto"),local("Helvetica");size-adjust:103.2%;ascent-override:94.0%;descent-override:24.2%;line-gap-override:0%}`;
