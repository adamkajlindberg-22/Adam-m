"use client";
import { useSyncExternalStore } from "react";

const KEY = "ljuset.notes.v1";
type Notes = Record<string, string>;
const NONE: Notes = {};
const listeners = new Set<() => void>();
let notes: Notes | undefined;

function load(): Notes {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? (Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) as Notes) : {};
  } catch {
    return {};
  }
}

/** The visitor's own words about a home. They never leave the browser. */
export function writeNote(id: string, text: string) {
  notes = { ...(notes ??= load()), [id]: text };
  if (!text) delete notes[id];
  try {
    localStorage.setItem(KEY, JSON.stringify(notes));
  } catch {
    // Private browsing: the notes live as long as the page does.
  }
  listeners.forEach((l) => l());
}

export const useNotes = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (notes ??= load()),
    () => NONE,
  );
