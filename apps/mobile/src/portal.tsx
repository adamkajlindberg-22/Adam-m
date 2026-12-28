import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Picture, Portal } from "@ljuset/domain";
import { useSettings } from "./settings";

const BASE = process.env.EXPO_PUBLIC_PORTAL_URL ?? "http://localhost:3000";

type State = { status: "loading" } | { status: "failed" } | { status: "ready"; portal: Portal; stale: boolean };
const Context = createContext<{ state: State; reload: () => Promise<void> }>({ state: { status: "loading" }, reload: async () => {} });
export const usePortal = () => useContext(Context);

/** Shows what the phone already has, then asks for news. A viewing in a basement has no signal. */
export function PortalProvider({ children }: { children: ReactNode }) {
  const { locale } = useSettings();
  const key = `portal.v1.${locale}`;
  const [state, setState] = useState<State>({ status: "loading" });

  const reload = useCallback(async () => {
    try {
      const res = await fetch(`${BASE}/api/portal/${locale}`);
      if (!res.ok) throw new Error(String(res.status));
      const portal = (await res.json()) as Portal;
      setState({ status: "ready", portal, stale: false });
      await AsyncStorage.setItem(key, JSON.stringify(portal));
    } catch {
      setState((s) => (s.status === "ready" ? { ...s, stale: true } : { status: "failed" }));
    }
  }, [locale, key]);

  useEffect(() => {
    void (async () => {
      const kept = await AsyncStorage.getItem(key).catch(() => null);
      if (kept) setState({ status: "ready", portal: JSON.parse(kept) as Portal, stale: true });
      await reload();
    })();
  }, [reload, key]);

  return <Context value={{ state, reload }}>{children}</Context>;
}

export function pictureSource(p: Picture, width: number) {
  const w = p.widths.find((x) => x >= width) ?? p.widths.at(-1);
  return { uri: `${BASE}/media/${p.path}-${w}.webp`, cacheKey: `${p.path}-${w}` };
}
