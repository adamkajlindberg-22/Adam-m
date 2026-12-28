"use client";
import { useEffect } from "react";
import type { LightPhase } from "@ljuset/domain";
import { openIn } from "@/lib/light-store";

/** The home opens in the light Adam has chosen for it, until the visitor chooses or goes on. */
export function OpeningLight({ light }: { light?: LightPhase }) {
  useEffect(() => {
    if (!light) return;
    openIn(light);
    return () => openIn(undefined);
  }, [light]);
  return null;
}
