"use client";
import { useSyncExternalStore } from "react";

const KEY = "ljuset.saved.v1";
const NONE: string[] = [];
const listeners = new Set<() => void>();
let ids: string[] | undefined;

function load(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}
const emit = () => listeners.forEach((l) => l());

export function toggleSaved(id: string) {
  const now = (ids ??= load());
  ids = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Private browsing: the list lives as long as the page does.
  }
  emit();
}

export const useSaved = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const other = (e: StorageEvent) => {
        if (e.key === KEY) {
          ids = load();
          emit();
        }
      };
      addEventListener("storage", other);
      return () => {
        listeners.delete(l);
        removeEventListener("storage", other);
      };
    },
    () => (ids ??= load()),
    () => NONE,
  );
