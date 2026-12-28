"use client";
import { useMemo } from "react";
import { buildPortal, buyersLike, englishOf, lookIn, translatePortal, zonedTime, type Circle, type Intake, type IntakeDraft, type Look, type Portal } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { useWords } from "@/lib/words";
import { useStudio } from "../context";

/** The homes that are out for everyone, as they look on their pages, and the way to find a picture on one of them. */
export function useOpenPortal(): { portal: Portal; look: Look } {
  const { library } = useStudio();
  const { locale } = useWords();
  return useMemo(() => {
    const swedish = buildPortal(library, ENTRANCE);
    return { portal: locale === "sv" ? swedish : translatePortal(swedish, englishOf(library, OVERRIDES_IN_ENGLISH)), look: lookIn(swedish.homes) };
  }, [library, locale]);
}

/** What Adam has written in a presentation and not saved. It stays while he looks at something else in the Studio. */
export const unsaved = new Map<string, IntakeDraft>();

export const buyersFor = (circle: Circle, draft: IntakeDraft) => buyersLike(circle, draft, (p) => p === draft.personId);

/** The presentation as whoever it is for would see it, also with what has not been saved. */
export function shownIntake(circle: Circle, kept: Intake, draft: IntakeDraft, look: Look): Intake {
  return {
    ...draft,
    createdAt: kept.createdAt,
    ideas: draft.ideas.map(({ from, ...idea }) => {
      const shown = from && (look(from.home, from.picture) ?? kept.ideas.find((i) => i.shown?.picture.id === from.picture)?.shown);
      return { ...idea, ...(shown ? { shown } : {}) };
    }),
    ...(draft.without.includes("buyers") ? {} : { buyers: buyersFor(circle, draft) }),
  };
}

/** A day and a time in Stockholm, whatever clock the computer has. */
export function meetingAt(day: string, time: string): string | undefined {
  const [y, m, d] = day.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return y && m && d && h !== undefined && min !== undefined ? zonedTime(y, m, d, h * 60 + min).toISOString() : undefined;
}
export const timeOf = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }) : "");
