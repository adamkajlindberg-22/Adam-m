import type { Library, StoredPicture } from "../library/library";
import type { PictureLabel, PictureVersion } from "./recipe";

type Shelf = Pick<Library, "media" | "versions">;

/** The version that stands in for a picture. A test never does, and nor does one made from a file that has since been replaced. */
export function versionInUse(library: Shelf, used: Record<string, string> | undefined, id: string): (PictureVersion & { picture: StoredPicture }) | undefined {
  const version = used?.[id] ? library.versions[used[id]] : undefined;
  if (!version || version.of !== id || version.test || version.base !== library.media[id]?.path) return undefined;
  const picture = library.media[version.id];
  return picture && { ...version, picture };
}

/** For a file that says it is altered but not how. */
export const ACCORDING_TO_FILE = { sv: "enligt uppgifter i bildfilen", en: "according to the picture file" };
/** What must stand on a picture made from another: what the first one said, and what has been done since. */
export const joinLabels = (...labels: (PictureLabel | undefined)[]): PictureLabel | undefined => {
  const all = labels.filter((l): l is PictureLabel => !!l);
  const words = (l: "sv" | "en") => [...new Set(all.map((x) => x[l]))].join("; ");
  return all.length ? { sv: words("sv"), en: words("en"), ai: all.some((l) => l.ai) } : undefined;
};

/** Pictures whose version no longer fits, because the source has put in another file. */
export const outdated = (library: Shelf, used: Record<string, string> | undefined): string[] =>
  Object.entries(used ?? {}).flatMap(([id, v]) => {
    const version = library.versions[v];
    return version && library.media[id] && version.base !== library.media[id].path ? [id] : [];
  });

/** Every version of one picture, the latest first. */
export const versionsOf = (library: Shelf, id: string): PictureVersion[] => Object.values(library.versions).filter((v) => v.of === id).sort((a, b) => b.at.localeCompare(a.at));

/** What stands on a film: everything that stands on its pictures. */
export function labelOfFilm(library: Shelf, pictures: string[]): PictureLabel | undefined {
  return joinLabels(...pictures.map((id) => library.versions[id]?.label ?? library.media[id]?.declared));
}
