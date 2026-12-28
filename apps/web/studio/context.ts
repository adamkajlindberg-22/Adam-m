"use client";
import { createContext, useContext, useMemo } from "react";
import { studioTexts } from "@ljuset/i18n/studio";
import type { Circle, Draft, FactKey, FactValue, FilmAsked, Library, OwnPicture, Person, StaffCommand, StaffPart, StudioCommand } from "@ljuset/domain";
import { mandateTexts } from "@ljuset/i18n/mandates";
import { peopleTexts } from "@ljuset/i18n/people";
import { factSpec } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import type { AskModel, Develop, StudioGateway, Uploaded, UploadKind } from "./gateway";
import type { Work } from "./workshop/Darkroom";

export interface StudioState {
  library: Library;
  circle: Circle;
  me?: Person;
  may(part: StaffPart): boolean;
  /** Carries out commands about people. Resolves to true when they are done. */
  act(...commands: StaffCommand[]): Promise<boolean>;
  /** Asks again who is here. */
  refresh(): Promise<void>;
  gateway: StudioGateway;
  voice(client: string, sound: Blob): Promise<string | undefined>;
  intakePicture(client: string, file: File): Promise<OwnPicture | undefined>;
  /** What Adam has typed but not saved, by home. It stays while he looks at something else in the Studio. */
  drafts: Map<string, Draft>;
  /** What has been done to pictures and not saved, so that a step can be taken back also after a look at something else. */
  work: Map<string, Work>;
  /** Makes a version and gives back its name, or nothing when it could not be made. */
  develop(asked: Develop): Promise<string | undefined>;
  askModel(asked: AskModel): Promise<{ id: string; test: boolean } | { why: "spent" | "moved" } | undefined>;
  /** Keeps a film and gives back its name. */
  keepFilm(asked: FilmAsked, film: Blob): Promise<string | undefined>;
  /** Resolves to true when it is saved. The reason it was not is shown at the foot of the page. */
  send(...commands: StudioCommand[]): Promise<boolean>;
  upload(files: File[], kind: UploadKind, onEach?: (done: number) => void): Promise<Uploaded[]>;
  fetchNow?: () => Promise<void>;
  busy: boolean;
  href(view: string): string;
}
export const StudioContext = createContext<StudioState | undefined>(undefined);
export const useStudio = () => useContext(StudioContext)!;

export function useStudioWords() {
  const { locale, say, format } = useWords();
  return useMemo(() => {
    const t = studioTexts(locale);
    const p = peopleTexts(locale);
    const m = mandateTexts(locale);
    const fact = (key: FactKey, value: FactValue | undefined | null): string => {
      if (value === undefined || value === null) return t.empty;
      if (Array.isArray(value)) return value.join(factSpec(key).kind === "lines" ? "\n" : "\n\n");
      if (typeof value === "boolean") return value ? t.yes : t.no;
      if (key === "status") return say.status[value as keyof typeof say.status] ?? String(value);
      if (typeof value === "string") return t.choices[value] ?? value;
      const { kind } = factSpec(key);
      return kind === "money" ? format.money(value) : kind === "year" ? String(value) : `${format.decimal(value)}${t.units[key] ? `\u00a0${t.units[key]}` : ""}`;
    };
    const moment = (iso: string) => `${format.date(new Date(iso))} ${format.time(new Date(iso))}`;
    return { t, p, m, say, format, locale, fact, moment };
  }, [locale, say, format]);
}
