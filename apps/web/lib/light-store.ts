"use client";
import { lightPhase, startOfDay, zonedParts, type LightPhase } from "@ljuset/domain";
import { useSyncExternalStore } from "react";

/** Minutes after midnight in Stockholm. `chosen` is set while the visitor holds the sun. */
interface LightState {
  minutes: number;
  chosen: boolean;
  phase: LightPhase;
  day: number;
}

const listeners = new Set<() => void>();
let state: LightState | undefined;
let timer: ReturnType<typeof setInterval> | undefined;

function read(chosenMinutes?: number): LightState {
  const now = new Date();
  const p = zonedParts(now);
  const day = startOfDay(now).getTime();
  const minutes = chosenMinutes ?? p.hour * 60 + p.minute;
  const at = chosenMinutes === undefined ? now : new Date(day + chosenMinutes * 60_000);
  return { minutes, chosen: chosenMinutes !== undefined, phase: lightPhase(at), day };
}

function set(next: LightState) {
  state = next;
  document.documentElement.dataset.light = next.phase;
  for (const l of listeners) l();
}

export const holdSun = (minutes: number) => set(read(minutes));
export const releaseSun = () => set(read());

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => {
    if (!state?.chosen) set(read());
  }, 30_000);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Undefined on the server and in the first paint: the time of day belongs to the visitor's clock. */
export function useLight(): LightState | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (state ??= read()),
    () => undefined,
  );
}
