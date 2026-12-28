"use client";
import { kept } from "./kept";

/** Somewhere to measure from, such as work. */
export interface Spot {
  name: string;
  lat: number;
  lng: number;
}
export const MOST_PLACES = 5;
const NONE: Spot[] = [];
const isSpot = (v: unknown): v is Spot => !!v && typeof v === "object" && typeof (v as Spot).name === "string" && typeof (v as Spot).lat === "number" && typeof (v as Spot).lng === "number";
export const places = kept<Spot[]>("ljuset.places.v1", NONE, (v) => (Array.isArray(v) ? v.filter(isSpot).slice(0, MOST_PLACES) : undefined));
