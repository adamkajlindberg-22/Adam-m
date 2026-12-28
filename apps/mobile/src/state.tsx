import { addNetworkStateListener } from "expo-network";
import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppState } from "react-native";
import { gateway } from "./gateway";
import { AppError, type Wrong } from "./gateway/gateway";
import * as files from "./phone/files";
import * as safe from "./phone/safe";
import * as store from "./phone/store";
import { Pocket } from "./pocket";
import { useSettings } from "./settings";

export const pocket = new Pocket(gateway, { store, safe, files, now: () => new Date().toISOString() });
const RETRY = 30_000;

/** Keeps the app's memory awake: when it comes to the front, when the signal comes back, and now and then while something waits. */
export function PocketProvider({ children }: { children: ReactNode }) {
  const { locale } = useSettings();
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    void (opened ? pocket.speak(locale) : pocket.open(locale).finally(() => setOpened(true)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opening happens once
  }, [locale]);
  useEffect(() => {
    if (!opened) return;
    const front = AppState.addEventListener("change", (s) => s === "active" && void pocket.refresh());
    const signal = addNetworkStateListener((s) => s.isInternetReachable && void pocket.refresh());
    const timer = setInterval(() => (pocket.state().waiting || pocket.state().online === false) && AppState.currentState === "active" && void pocket.refresh(), RETRY);
    return () => {
      front.remove();
      signal.remove();
      clearInterval(timer);
    };
  }, [opened]);
  return children;
}
export const useApp = () => useSyncExternalStore(pocket.subscribe, pocket.state, pocket.state);

/** The client who is signed in. */
export function useMe() {
  const { circle, signedIn } = useApp();
  return { circle, person: signedIn ? circle.people[0] : undefined };
}
export const useHomes = () => useApp().portal?.homes ?? [];

/** For the few things that need the portal's answer before the client can go on. */
export function useTry() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Wrong>();
  const run = useCallback(async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(undefined);
    try {
      return await work();
    } catch (e) {
      setError(e instanceof AppError ? e.code : "trouble");
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return useMemo(() => ({ busy, error, run }), [busy, error, run]);
}

/** The time, for what is ahead and what has been. A screen that is open for an hour moves on by itself. */
const Now = createContext(new Date());
export const useNow = () => use(Now);
export function NowProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const front = AppState.addEventListener("change", (s) => s === "active" && setNow(new Date()));
    return () => {
      clearInterval(timer);
      front.remove();
    };
  }, []);
  return <Now value={now}>{children}</Now>;
}
