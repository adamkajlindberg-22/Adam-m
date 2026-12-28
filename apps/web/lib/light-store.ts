"use client";
import { lightPhase, startOfDay, zonedParts, type LightPhase } from "@ljuset/domain";
import { themes } from "@ljuset/design";
import { useSyncExternalStore } from "react";
import { APPEARANCE_KEY, type Appearance } from "./light-script";

export interface LightState {
  /** Minutes after midnight in Stockholm. */
  minutes: number;
  /** True while the visitor holds the sun. */
  chosen: boolean;
  /** What the sun gives at that time. */
  sun: LightPhase;
  /** What the pages wear: the sun's light, or the light or dark the visitor has asked for. */
  phase: LightPhase;
  appearance: Appearance;
  day: number;
}

const FIXED = { light: "day", dark: "night" } as const;
const listeners = new Set<() => void>();
/** The light that Adam has chosen for the home that is open. It gives way to the visitor's own choice. */
let opening: LightPhase | undefined;
let state: LightState | undefined;
let timer: ReturnType<typeof setInterval> | undefined;

function stored(): Appearance {
  try {
    const v = localStorage.getItem(APPEARANCE_KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return state?.appearance ?? "auto";
  }
}

function read(appearance: Appearance, chosenMinutes?: number): LightState {
  const now = new Date();
  const p = zonedParts(now);
  const day = startOfDay(now).getTime();
  const minutes = chosenMinutes ?? p.hour * 60 + p.minute;
  const chosen = chosenMinutes !== undefined;
  const sun = lightPhase(chosen ? new Date(day + minutes * 60_000) : now);
  return { minutes, chosen, sun, phase: chosen ? sun : appearance === "auto" ? (opening ?? sun) : FIXED[appearance], appearance, day };
}
const current = () => (state ??= read(stored()));

function set(next: LightState) {
  state = next;
  document.documentElement.dataset.light = next.phase;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themes[next.phase].ground);
  for (const l of listeners) l();
}

export const holdSun = (minutes: number) => set(read(current().appearance, minutes));
export function openIn(light: LightPhase | undefined) {
  opening = light;
  if (!state?.chosen) releaseSun();
}
export const releaseSun = () => set(read(current().appearance));
export const isDark = (s: LightState) => themes[s.phase].scheme === "dark";

export function setAppearance(appearance: Appearance) {
  try {
    if (appearance === "auto") localStorage.removeItem(APPEARANCE_KEY);
    else localStorage.setItem(APPEARANCE_KEY, appearance);
  } catch {
    // Private browsing: the choice lives as long as the page does.
  }
  set(read(appearance));
}

/** The new light spreads over the page from the button that lit it. */
export function spreadAppearance(appearance: Appearance, from: Element) {
  const root = document.documentElement;
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setAppearance(appearance);
  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.dataset.spreading = "";
  const change = document.startViewTransition(() => setAppearance(appearance));
  change.ready
    .then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] }, { duration: 700, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }))
    .catch(() => {});
  change.finished.finally(() => delete root.dataset.spreading);
}

/** Another language is another document to React, which would forget the light the visitor sits in. */
export const keepLight = () => set(current());

function subscribe(listener: () => void) {
  if (!listeners.size) {
    timer = setInterval(() => {
      if (!state?.chosen) releaseSun();
    }, 30_000);
    addEventListener("storage", fromOtherTab);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      removeEventListener("storage", fromOtherTab);
    }
  };
}
const fromOtherTab = (e: StorageEvent) => {
  if (e.key === APPEARANCE_KEY) set(read(stored()));
};

/** Undefined on the server and in the first paint: the time of day belongs to the visitor's clock. */
export const useLight = () => useSyncExternalStore(subscribe, current, () => undefined);
