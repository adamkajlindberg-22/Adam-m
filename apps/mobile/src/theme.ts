import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { themes, type Theme } from "@ljuset/design";
import { lightPhase } from "@ljuset/domain";

/** The app follows the same daylight in Stockholm as the website. */
export function useTheme(): Theme {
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
  return themes[light];
}

export const type = { display: "InstrumentSerif_400Regular", text: "InstrumentSans_400Regular", strong: "InstrumentSans_600SemiBold" } as const;
export const gutter = 20;
