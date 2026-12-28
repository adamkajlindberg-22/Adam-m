import { joinLabels, records, versionInUse, type Library, type PictureLabel, type StoredPicture } from "@ljuset/domain";
import { labelText } from "./file";

export interface Leaving {
  id: string;
  /** What the file is called in the bundle. */
  name: string;
  room: string;
  alt: string;
  picture: StoredPicture;
  /** The version it is, or the picture's own id. */
  version: string;
  label?: PictureLabel;
  /** The label is already in the picture's own points. */
  drawn: boolean;
}
const nameOf = (s: string) => s.toLocaleLowerCase("sv").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "bild";

/**
 * Which pictures of a home go out, in the order one walks, and what must stand on each. The server and the test link both
 * go by this list, so there is no way out without the label.
 */
export function leaving(library: Library, listingId: string): { name: string; pictures: Leaving[]; captions: string } | undefined {
  const record = records(library).find((r) => r.stored.listing.id === listingId);
  if (!record) return undefined;
  const { home } = record;
  const order = [...home.walk.flatMap((r) => r.media.map((id) => ({ id, room: r.label }))), ...home.surroundings.map((id) => ({ id, room: "" }))];
  const placed = new Set(order.map((x) => x.id));
  const all = [...order, ...home.media.filter((m) => !placed.has(m.id)).map((m) => ({ id: m.id, room: m.kind === "floorplan" ? "Planritning" : "" }))];
  const pictures = all.flatMap(({ id, room }, i): Leaving[] => {
    const version = versionInUse(library, home.versions, id);
    const picture = version?.picture ?? library.media[id];
    if (!picture) return [];
    const alt = home.alt[id] ?? home.media.find((m) => m.id === id)?.caption ?? "";
    const own = home.altered[id]?.what;
    const label = joinLabels(version ? version.label : picture.declared, own ? { sv: own, en: own, ai: false } : undefined);
    return [{ id, name: `${String(i + 1).padStart(2, "0")}-${nameOf(alt || room || home.address)}.jpg`, room, alt, picture, version: version?.id ?? id, ...(label ? { label } : {}), drawn: !!version?.label }];
  });
  const cell = (c: string) => `"${c.replaceAll('"', '""')}"`;
  const lines = ["Fil;Rum;Bildtext;Märkning", ...pictures.map((p) => [p.name, p.room, p.alt, p.label ? labelText(p.label, "sv") : ""].map(cell).join(";"))];
  return { name: `${home.slug}-bilder.zip`, pictures, captions: `\uFEFF${lines.join("\r\n")}\r\n` };
}
