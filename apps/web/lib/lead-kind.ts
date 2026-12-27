"use client";
import type { LeadKind } from "@ljuset/domain";
import { useSyncExternalStore } from "react";

let kind: LeadKind | undefined;
const listeners = new Set<() => void>();

/** A link such as "Boka värdering" decides which part of the form is open when the visitor arrives. */
export function chooseKind(next: LeadKind) {
  kind = next;
  listeners.forEach((l) => l());
}
export const useChosenKind = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => kind,
    () => undefined,
  );
