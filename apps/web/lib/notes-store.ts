"use client";
import { kept } from "./kept";

type Notes = Record<string, string>;
const NONE: Notes = {};
const notes = kept<Notes>("ljuset.notes.v1", NONE, (v) => (v && typeof v === "object" ? (Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) as Notes) : undefined));

/** The visitor's own words about a home. They never leave the browser. */
export function writeNote(id: string, text: string) {
  const { [id]: _old, ...rest } = notes.get();
  notes.set(text ? { ...rest, [id]: text } : rest);
}
export const useNotes = notes.use;
