"use client";
import { kept } from "./kept";

const NONE: string[] = [];
export const saved = kept<string[]>("ljuset.saved.v1", NONE, (v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined));
export const useSaved = saved.use;
export const toggleSaved = (id: string) => {
  const now = saved.get();
  saved.set(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
};
