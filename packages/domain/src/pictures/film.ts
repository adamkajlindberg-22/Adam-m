import { flag, InputError, isRecord, list, number, object, oneOf, text, type Reader } from "../library/read";
import type { HomeRecord, Library } from "../library/library";
import type { ListingOverride } from "../listings/types";
import { PACE } from "./direction";
import type { PictureLabel } from "./recipe";

export interface Cue {
  from: number;
  to: number;
  text: string;
  en?: string;
}
/** What Adam has to say about a clip, since nothing in the file tells it. */
export interface ClipNote {
  /** What a computer has changed in it. */
  altered?: PictureLabel;
  /** Filmed from the air, with the number of the permit to spread it. */
  air?: { permit: string };
}
/** What Adam's browser says about a film it has put together. */
export interface FilmAsked {
  listingId: string;
  format: "tall" | "wide";
  seconds: number;
  cues: Cue[];
  spoken: boolean;
  /** The words lie in the picture itself. */
  drawn?: boolean;
  /** What is seen in it: the version of a picture, or the picture itself where there is none. */
  pictures: string[];
  clips: ClipNote[];
}
/** A finished film. Like the versions of a picture, films are only added. */
export interface FilmFile extends Omit<FilmAsked, "spoken"> {
  id: string;
  /** Below the films folder, or complete when it starts with a slash. */
  path: string;
  type: "video/mp4" | "video/webm";
  size: number;
  /** The labels that are drawn into it. */
  said: string[];
  at: string;
  by: string;
}
export const FORMATS = { tall: { width: 1080, height: 1920 }, wide: { width: 1920, height: 1080 } } as const;
export const LONGEST_FILM = 180;
/** Pictures go over in each other, and the film ends with the address and who to call. */
export const FADE = 0.8;
export const CLOSING = 3.5;

export interface Timeline {
  scenes: { from: number; to: number }[];
  /** When the last page begins. */
  closing: number;
  total: number;
}
const tenth = (n: number) => Math.round(n * 10) / 10;
/** When every scene begins and ends. The last one waits for a voice that is not done. */
export function timelineOf(seconds: number[], voice = 0): Timeline {
  let at = 0;
  const scenes = seconds.map((s) => ({ from: at, to: (at = tenth(at + s)) }));
  const closing = Math.max(at, tenth(voice - CLOSING + 1.5));
  if (scenes.length) scenes.at(-1)!.to = closing;
  return { scenes, closing, total: tenth(closing + CLOSING) };
}
/** Seconds for every picture so that they last as long as the voice, as far as a film can stand it. */
export const paceFor = (voice: number, pictures: number, clips: number): number =>
  Math.min(PACE.slowest, Math.max(PACE.fastest, Math.round(((voice - clips) / Math.max(1, pictures)) * 2) / 2));

const LINE = 74;
/** Cuts what is said into pieces short enough to read, at the end of a sentence, at a comma or between two words. */
function pieces(script: string): string[] {
  const out: string[] = [];
  for (const sentence of script.split(/(?<=[.!?…])\s+|\n+/)) {
    let left = sentence.trim();
    while (left.length > LINE) {
      const part = left.slice(0, LINE + 1);
      // Not so early that the first piece is a single word, and in the middle rather than leaving one word alone.
      const near = Math.min(LINE, Math.ceil(left.length / 2) + 12);
      const comma = part.slice(0, near).lastIndexOf(", ") + 1;
      const cut = comma > 24 ? comma : left.slice(0, near + 1).lastIndexOf(" ");
      const end = cut > 0 ? cut : LINE;
      out.push(left.slice(0, end).trim());
      left = left.slice(end).trim();
    }
    if (left) out.push(left);
  }
  return out;
}
/** The words of a voice with a first guess at when they are said: longer pieces take longer, and a full stop is a breath. */
export function cuesOf(script: string, voice: number): Cue[] {
  const parts = pieces(script);
  const weight = (p: string) => p.length + (/[.!?…]$/.test(p) ? 9 : 3);
  const all = parts.reduce((n, p) => n + weight(p), 0);
  let at = 0;
  return parts.map((p) => {
    const from = at;
    at += (weight(p) / all) * voice;
    return { from: tenth(from), to: tenth(at), text: p };
  });
}
/** Moves the beginning of one piece, and with it the end of the one before. */
export function startAt(cues: Cue[], i: number, from: number): Cue[] {
  const low = i ? cues[i - 1]!.from + 0.3 : 0;
  const at = tenth(Math.min(Math.max(from, low), cues[i]!.to - 0.3));
  return cues.map((c, n) => (n === i ? { ...c, from: at } : n === i - 1 ? { ...c, to: at } : c));
}

const clock = (s: number) => {
  const ms = Math.round(s * 1000);
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return `${two(ms / 3_600_000)}:${two((ms / 60_000) % 60)}:${two((ms / 1000) % 60)}.${String(ms % 1000).padStart(3, "0")}`;
};
const plain = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s*\n\s*/g, " ");
/** The captions as a browser wants them. A piece without English is left out of the English ones. */
export function captionsFile(cues: Cue[], locale: "sv" | "en"): string {
  const said = cues.flatMap((c) => {
    const words = locale === "en" ? c.en : c.text;
    return words ? [`${clock(c.from)} --> ${clock(c.to)}\n${plain(words)}\n`] : [];
  });
  return ["WEBVTT\n", ...said].join("\n");
}

const seconds = number(0, LONGEST_FILM + 10);
const label = text(300);
const readFilm: Reader<FilmAsked> = object(
  {
    listingId: text(80),
    format: oneOf("tall", "wide"),
    seconds,
    cues: list(object({ from: seconds, to: seconds, text: label, en: label }, ["from", "to", "text"]), 200),
    spoken: flag,
    drawn: flag,
    pictures: list(text(80), 60),
    clips: list(object({ altered: object({ sv: label, en: label, ai: flag }, ["sv", "en", "ai"]), air: object({ permit: text(80) }, ["permit"]) }, []), 30),
  },
  ["listingId", "format", "seconds", "cues", "spoken", "pictures", "clips"],
) as Reader<FilmAsked>;
/** What came with a film, or an InputError. */
export function readFilmAsked(value: unknown): FilmAsked {
  if (!isRecord(value)) throw new InputError("film");
  const film = readFilm(value, "film");
  if (film.seconds < 1 || film.seconds > LONGEST_FILM) throw new InputError("film.seconds");
  // Whoever cannot hear it must still know what is said.
  if (film.spoken && !film.cues.some((c) => c.text.trim())) throw new InputError("film.cues");
  if (film.cues.some((c, i) => c.to <= c.from || c.to > film.seconds + 1 || c.from < (film.cues[i - 1]?.from ?? 0))) throw new InputError("film.cues");
  if (film.clips.some((c) => (c.altered && !(c.altered.sv.trim() && c.altered.en.trim())) || (c.air && !c.air.permit.trim()))) throw new InputError("film.clips");
  return film;
}

type Shelf = Pick<Library, "media" | "versions">;
/** What must stand on a film: what stands on its pictures now, and what Adam has said about its clips. The first is the Swedish of it. */
export function labelsOfFilm(library: Shelf, edit: Pick<ListingOverride, "altered"> | undefined, film: Pick<FilmFile, "pictures" | "clips">): { what: string; ai: boolean }[] {
  const all = [
    ...film.pictures.map((id) => {
      const version = library.versions[id];
      const label = version ? version.label : library.media[id]?.declared;
      const own = edit?.altered?.[version?.of ?? id]?.what;
      return { what: [label?.sv, own].filter(Boolean).join("; "), ai: !!label?.ai };
    }),
    ...film.clips.map((c) => ({ what: c.altered?.sv ?? "", ai: !!c.altered?.ai })),
  ].filter((l) => l.what);
  return [...new Map(all.map((l) => [`${l.what}${l.ai}`, l])).values()];
}
/** A film made before one of its pictures got its label says too little. */
export const saysTooLittle = (library: Shelf, edit: Pick<ListingOverride, "altered"> | undefined, film: FilmFile): boolean => labelsOfFilm(library, edit, film).some((l) => !film.said.includes(l.what));
/** The words that a film may need in English, besides those of the pictures. */
export const englishOfClips = (film: Pick<FilmFile, "clips">): [string, string][] => film.clips.flatMap((c) => (c.altered ? [[c.altered.sv, c.altered.en] as [string, string]] : []));

/** Only the home's own pictures may be filmed, and never one that waits for the seller's yes or that no real model has made. */
export function mayFilm(library: Pick<Library, "versions">, record: Pick<HomeRecord, "stored" | "edit">, pictures: string[]): boolean {
  const own = new Set([...record.stored.listing.media, ...(record.edit?.pictures ?? [])].map((m) => m.id));
  const waiting = new Set(Object.values(record.edit?.waiting ?? {}));
  return pictures.every((id) => own.has(library.versions[id]?.of ?? id) && !library.versions[id]?.test && !waiting.has(id));
}
