import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { themes, type Theme } from "@ljuset/design";
import { lightPhase } from "@ljuset/domain";
import { isLocale, texts, type Locale } from "@ljuset/i18n";
import { appTexts } from "@ljuset/i18n/app";
import { clientTexts } from "@ljuset/i18n/client";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { sellingTexts } from "@ljuset/i18n/selling";
import * as store from "./phone/store";

export type Appearance = "auto" | "light" | "dark";
interface Settings {
  appearance: Appearance;
  locale: Locale;
}
const KEY = "settings";
/** A phone in Swedish gets Swedish, every other phone English. */
const first: Settings = { appearance: "auto", locale: Intl.DateTimeFormat().resolvedOptions().locale.startsWith("sv") ? "sv" : "en" };

const Context = createContext<Settings & { change: (s: Partial<Settings>) => void }>({ ...first, change: () => {} });
export const useSettings = () => use(Context);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>();
  useEffect(() => {
    void store.read<Partial<Record<keyof Settings, string>>>(KEY).then((s = {}) => setSettings({ appearance: s.appearance === "light" || s.appearance === "dark" ? s.appearance : "auto", locale: isLocale(s.locale) ? s.locale : first.locale }));
  }, []);
  const change = useCallback((next: Partial<Settings>) => {
    setSettings((s = first) => {
      const all = { ...s, ...next };
      void store.write(KEY, all);
      return all;
    });
  }, []);
  const value = useMemo(() => settings && { ...settings, change }, [settings, change]);
  // The splash screen stays until the choice is read, so the app never opens in the wrong light.
  return value ? <Context value={value}>{children}</Context> : null;
}

/** Every word the app has: `a` its own, `t` a client's, `k` what the portal knows and `w` what a seller sees. */
export function useWords() {
  const { locale } = useSettings();
  return useMemo(() => ({ locale, ...texts(locale), a: appTexts(locale), t: clientTexts(locale), k: knowledgeTexts(locale), w: sellingTexts(locale) }), [locale]);
}

/** The app follows the same daylight in Stockholm as the website, until its owner asks for light or dark. */
function useDaylight(): Theme {
  const { appearance } = useSettings();
  const [light, setLight] = useState(() => lightPhase(new Date()));
  useEffect(() => {
    const update = () => setLight(lightPhase(new Date()));
    const timer = setInterval(update, 60_000);
    const back = AppState.addEventListener("change", (s) => s === "active" && update());
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, []);
  return themes[appearance === "light" ? "day" : appearance === "dark" ? "night" : light];
}

/** Some parts are always in the evening light, as on the web: the key and the sums. A whole page that people work in follows their own choice. */
const Light = createContext<Theme | undefined>(undefined);
export const Night = ({ children }: { children: ReactNode }) => <Light value={themes.night}>{children}</Light>;
export function useTheme(): Theme {
  const around = use(Light);
  const now = useDaylight();
  return around ?? now;
}
