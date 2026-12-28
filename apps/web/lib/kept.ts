"use client";
import { useSyncExternalStore } from "react";

/** Something the browser remembers between visits, shared by every part of the page that shows it. */
export function kept<T>(key: string, none: T, read: (value: unknown) => T | undefined) {
  const listeners = new Set<() => void>();
  let now: { value: T } | undefined;
  const load = (): T => {
    try {
      const text = localStorage.getItem(key);
      return (text ? read(JSON.parse(text)) : undefined) ?? none;
    } catch {
      return none;
    }
  };
  const get = () => (now ??= { value: load() }).value;
  const tell = () => listeners.forEach((l) => l());
  const subscribe = (l: () => void) => {
    listeners.add(l);
    const other = (e: StorageEvent) => {
      if (e.key !== key) return;
      now = undefined;
      tell();
    };
    addEventListener("storage", other);
    return () => {
      listeners.delete(l);
      removeEventListener("storage", other);
    };
  };
  return {
    get,
    subscribe,
    set(value: T) {
      now = { value };
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Private browsing: it lasts as long as the page does.
      }
      tell();
    },
    // eslint-disable-next-line react-hooks/rules-of-hooks -- called as a hook, under a name that begins with use
    use: () => useSyncExternalStore(subscribe, get, () => none),
  };
}
