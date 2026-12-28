import type { Locale } from "@ljuset/i18n";

/** Swedish lives at the root and English under /en, with the same addresses after that. */
export const localize = (locale: Locale, path: string) => (locale === "sv" ? path : path === "/" ? "/en" : `/en${path}`);

export function routesFor(locale: Locale) {
  const to = (path: string) => localize(locale, path);
  return {
    start: to("/"),
    homes: to("/bostader"),
    home: (slug: string) => to(`/bostader/${slug}`),
    saved: to("/sparade"),
    calculators: to("/kalkyler"),
    areas: to("/omraden"),
    area: (id: string) => to(`/omraden/${id}`),
    ask: to("/fraga"),
    agent: to("/adam"),
    key: to("/#nyckeln"),
    /** A personal key or a viewing's code. */
    open: (code: string) => to(`/nyckel/${code}`),
    signIn: to("/logga-in"),
    room: to("/mitt-rum"),
    account: to("/konto"),
    studio: to("/studio"),
  };
}
/** The addresses without a language, which is what a page tells the header it is. */
export const routes = routesFor("sv");
