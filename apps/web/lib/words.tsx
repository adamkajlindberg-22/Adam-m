"use client";
import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from "react";
import { texts, type Locale } from "@ljuset/i18n";
import { keepLight } from "./light-store";
import { routesFor } from "./routes";

const make = (locale: Locale) => ({ locale, ...texts(locale), routes: routesFor(locale) });
const Context = createContext(make("sv"));

export function Words({ locale, children }: { locale: Locale; children: ReactNode }) {
  useLayoutEffect(keepLight, [locale]);
  return <Context value={useMemo(() => make(locale), [locale])}>{children}</Context>;
}

/** Words, number formats and addresses in the language of the page. */
export const useWords = () => useContext(Context);
