"use client";
import { kept } from "./kept";

/** What the visitor counts with. The same figures hold for every home, so that they can be compared. */
export interface Numbers {
  /** In kronor. Left out, the down payment is the smallest that the rules allow. */
  down?: number;
  interest?: number;
  buyers?: number;
  /** A price of one's own for a home that has none, or for one that is being bid on. `own` belongs to no home. */
  prices: Record<string, number>;
  fee?: number;
  operating?: number;
}
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const NONE: Numbers = { prices: {} };
export const numbers = kept<Numbers>("ljuset.numbers.v1", NONE, (v) => {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const some = (k: keyof Numbers) => (isNumber(o[k]) ? { [k]: o[k] } : {});
  return { ...some("down"), ...some("interest"), ...some("buyers"), ...some("fee"), ...some("operating"), prices: Object.fromEntries(Object.entries((o.prices as object) ?? {}).filter(([, x]) => isNumber(x))) };
});
export const useNumbers = numbers.use;
export const setNumbers = (next: Partial<Numbers>) => numbers.set({ ...numbers.get(), ...next });
export const setPrice = (id: string, price: number | undefined) => {
  const { [id]: _old, ...prices } = numbers.get().prices;
  setNumbers({ prices: price === undefined ? prices : { ...prices, [id]: price } });
};
