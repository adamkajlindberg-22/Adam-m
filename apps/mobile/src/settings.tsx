import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { themes, type Theme } from "@ljuset/design";
import { lightPhase } from "@ljuset/domain";
import { isLocale, texts, type Locale } from "@ljuset/i18n";

type Appearance = "auto" | "light" | "dark";
interface Settings {
  appearance: Appearance;
  locale: Locale;
}
const KEY = "settings.v1";
/** A phone in Swedish gets Swedish, every other phone English. */
const first: Settings = { appearance: "auto", locale: Intl.DateTimeFormat().resolvedOptions().locale.startsWith("sv") ? "sv" : "en" };

const Context = createContext<Settings & { change: (s: Partial<Settings>) => void }>({ ...first, change: () => {} });
export const useSettings = () => useContext(Context);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>();
  useEffect(() => {
    void AsyncStorage.getItem(KEY)
      .then((kept) => {
        const s = JSON.parse(kept ?? "{}") as Partial<Record<keyof Settings, string>>;
        setSettings({ appearance: s.appearance === "light" || s.appearance === "dark" ? s.appearance : "auto", locale: isLocale(s.locale) ? s.locale : first.locale });
      })
      .catch(() => setSettings(first));
  }, []);
  const change = useCallback((next: Partial<Settings>) => {
    setSettings((s = first) => {
      const all = { ...s, ...next };
      void AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => {});
      return all;
    });
  }, []);
  const value = useMemo(() => settings && { ...settings, change }, [settings, change]);
  // The splash screen stays until the choice is read, so the app never opens in the wrong light.
  return value ? <Context value={value}>{children}</Context> : null;
}

export function useWords() {
  const { locale } = useSettings();
  return useMemo(() => ({ locale, ...texts(locale) }), [locale]);
}

/** The app follows the same daylight in Stockholm as the website, until its owner asks for light or dark. */
export function useTheme(): Theme {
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
