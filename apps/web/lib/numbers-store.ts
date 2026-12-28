"use client";
import type { Numbers } from "@ljuset/domain";
import { kept } from "./kept";

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const NONE: Numbers = { prices: {} };
export const numbers = kept<Numbers>("ljuset.numbers.v1", NONE, (v) => {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const some = (k: keyof Numbers) => (isNumber(o[k]) ? { [k]: o[k] } : {});
  return { ...some("down"), ...some("interest"), ...some("buyers"), ...some("fee"), ...some("operating"), ...some("month"), prices: Object.fromEntries(Object.entries((o.prices as object) ?? {}).filter(([, x]) => isNumber(x))) };
});
export const useNumbers = numbers.use;
export const setNumbers = (next: Partial<Numbers>) => numbers.set({ ...numbers.get(), ...next });
export const setPrice = (id: string, price: number | undefined) => {
  const { [id]: _old, ...prices } = numbers.get().prices;
  setNumbers({ prices: price === undefined ? prices : { ...prices, [id]: price } });
};
