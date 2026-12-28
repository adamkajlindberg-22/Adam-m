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

export interface Size {
  width: number;
  height: number;
}
/** Where the whole picture lies in relation to the frame, in the frame's own measure. */
export interface Placed {
  x: number;
  y: number;
  width: number;
}
const NEAR = 1.14;
const EASY = 1.05;
/** So much of the way along a picture does the camera go. The ends are left out, since little happens there. */
const WAY = 0.56;

/**
 * Where the camera begins and ends. The page and the film workshop both ask here, so what Adam sees in the one is what he
 * gets in the other. The camera pans along the side that does not fit, and leans in where everything fits.
 */
export function camera(move: Move, picture: Size, frame: Size): [Placed, Placed] {
  const cover = Math.max(frame.width / picture.width, frame.height / picture.height);
  const place = (zoom: number, along = 0.5, down = 0.5): Placed => {
    const width = picture.width * cover * zoom;
    const height = picture.height * cover * zoom;
    return { x: (frame.width - width) * along, y: (frame.height - height) * down, width };
  };
  const pan = (axis: "x" | "y", forward: boolean): [Placed, Placed] => {
    const spare = axis === "x" ? (picture.width * cover) / frame.width - 1 : (picture.height * cover) / frame.height - 1;
    const [zoom, way] = spare > 0.12 ? [EASY, WAY] : [NEAR, 1];
    const at = (p: number) => (axis === "x" ? place(zoom, p) : place(zoom, 0.5, p));
    const ends = [at(0.5 - way / 2), at(0.5 + way / 2)] as [Placed, Placed];
    return forward ? ends : [ends[1], ends[0]];
  };
  switch (move) {
    case "in":
      return [place(1), place(NEAR)];
    case "out":
      return [place(NEAR), place(1)];
    case "left":
      return pan("x", false);
    case "right":
      return pan("x", true);
    case "up":
      return pan("y", false);
    case "down":
      return pan("y", true);
    case "still":
      return [place(1), place(1)];
  }
}
/** The move for a picture that nobody has directed: along the side that does not fit, and every other time back. */
export const usualMove = (picture: Size, frame: Size, nth: number): Move => {
  const across = picture.width / picture.height > frame.width / frame.height;
  return across ? (nth % 2 ? "left" : "right") : nth % 2 ? "up" : "down";
};

/**
 * A first film to go on from: the opening picture, one or two from every room in the order one walks, and what is around
 * the building. The camera leans in at the start and lets go at the end.
 */
export function suggestShots(home: { hero?: string; rooms: string[][]; surroundings: string[] }, sizeOf: (media: string) => Size | undefined): DirectedShot[] {
  const seen = new Set<string>();
  const take = (ids: string[], most: number) => ids.filter((m) => sizeOf(m) && !seen.has(m) && seen.add(m)).slice(0, most);
  const chosen = [...take(home.hero ? [home.hero] : [], 1), ...home.rooms.flatMap((r) => take(r.filter((m) => m !== home.hero), r.length > 3 ? 2 : 1)), ...take(home.surroundings, 1)];
  const tall = (m: string) => sizeOf(m)!.height > sizeOf(m)!.width;
  const usual = (m: string, i: number): Move => (tall(m) ? (i % 2 ? "up" : "down") : i % 2 ? "left" : "right");
  return chosen.map((media, i) => ({ media, move: i === 0 ? "in" : i === chosen.length - 1 ? "out" : usual(media, i) }));
}
