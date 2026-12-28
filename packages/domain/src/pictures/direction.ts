import type { LightPhase } from "../light/phase";
import type { PictureLabel } from "./recipe";

/** How the camera moves over a picture. */
export const MOVES = ["in", "out", "left", "right", "up", "down", "still"] as const;
export type Move = (typeof MOVES)[number];

export interface DirectedShot {
  media: string;
  move: Move;
}
/** What Adam decides about the presentation. The order of the rooms and of the pictures in them lies with the rooms. */
export interface Direction {
  /** The light the home opens in. A visitor who has chosen light or dark keeps it. */
  light?: LightPhase;
  /** How the camera moves over the first picture. */
  opening?: Move;
  /** The pictures of the film in order. Without it the film finds them by itself, room by room. */
  shots?: DirectedShot[];
  /** Seconds for every picture in the film. */
  seconds?: number;
}
export const PACE = { slowest: 8, usual: 5, fastest: 3 } as const;

export interface Cue {
  from: number;
  to: number;
  text: string;
}
/** A finished film. Like the versions of a picture, films are only added. */
export interface FilmFile {
  id: string;
  listingId: string;
  format: "tall" | "wide";
  /** Below the films folder, or complete when it starts with a slash. */
  path: string;
  type: "video/mp4" | "video/webm";
  size: number;
  seconds: number;
  /** What is said in it. A film with a voice always has them. */
  cues: Cue[];
  /** Set when an altered picture is in it. It follows from the pictures and is not written by hand. */
  label?: PictureLabel;
  at: string;
  by: string;
}
export const FORMATS = { tall: { width: 1080, height: 1920 }, wide: { width: 1920, height: 1080 } } as const;
