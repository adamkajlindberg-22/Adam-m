import type { Entrance } from "../listings/overrides/index";
import { openHomes, OWN, type Library } from "../library/library";
import type { PresentedListing } from "../listings/types";
import { labelsOfFilm } from "../pictures/film";
import { versionInUse } from "../pictures/versions";
import type { AgentView, Cards, EntranceView, FilmView, Home, HomeSummary, Picture, Portal } from "./model";

const ORDER = { bidding: 0, "for-sale": 1, coming: 2, reserved: 3, sold: 4, withdrawn: 5 } as const;

/**
 * Joins facts, Adam's layer and our own pictures into what the pages show. Pure, so the server, the test link
 * and the Studio's preview all give the same page. `shown` is every open home unless the Studio asks for others.
 */
export function buildPortal(library: Library, entrance: Entrance, shown: PresentedListing[] = openHomes(library)): Portal {
  const { media } = library;
  const pictures = new Map<string, Picture>();
  const picture = (listing: PresentedListing, id: string): Picture | undefined => {
    // The label belongs to the version and comes with it. Nothing Adam has written can take it away.
    const version = versionInUse(library, listing.versions, id);
    const stored = version?.picture ?? media[id];
    const item = listing.media.find((m) => m.id === id);
    if (!stored || !item) return undefined;
    const { path, widths, width, height, blur, mark } = stored;
    const made: Picture = { id, path, widths, width, height, ...(mark ? { mark } : {}), blur, alt: listing.alt[id] ?? item.caption ?? listing.address, caption: item.caption };
    const altered = listing.altered[id];
    // The original is never one of the home's pictures. It is only seen beside the altered one.
    const beforeId = altered?.originalId ?? (version?.label ? id : undefined);
    const before = beforeId ? media[beforeId] : undefined;
    const label = version ? version.label : stored.declared;
    const what = alteredWords(label?.sv, altered?.what);
    if (what) made.altered = { what, ...(label?.ai ? { ai: true } : {}), original: before && { id: `${beforeId}-original`, path: before.path, widths: before.widths, width: before.width, height: before.height, blur: before.blur, alt: made.alt } };
    pictures.set(id, made);
    return made;
  };
  const some = (list: (Picture | undefined)[]) => list.filter((p): p is Picture => !!p);

  const homes = shown
    .flatMap((l): Home[] => {
      const hero = l.hero ? picture(l, l.hero) : undefined;
      if (!hero) return [];
      const plan = l.media.find((m) => m.kind === "floorplan");
      const { media: _m, rooms, walk, surroundings, alt: _a, altered: _b, hero: _h, versions: _v, direction, films, ...facts } = l;
      const { shots, ...directed } = direction;
      const film = (id?: string): FilmView | undefined => {
        const f = id ? library.films[id] : undefined;
        if (!f || f.listingId !== l.id) return undefined;
        const altered = labelsOfFilm(library, l, f);
        return { id: f.id, path: f.path, type: f.type, seconds: f.seconds, cues: f.cues, ...(f.drawn ? { drawn: true } : {}), ...(altered.length ? { altered } : {}) };
      };
      const [tall, wide] = [film(films.tall), film(films.wide)];
      const chosen = (shots ?? []).flatMap(({ media: m, move }) => {
        const p = picture(l, m);
        return p ? [{ picture: p, move }] : [];
      });
      const known = walk.length ? walk : [{ id: "bilder", label: l.address, media: l.media.filter((m) => m.kind === "photo").map((m) => m.id) }];
      return [
        {
          ...facts,
          documents: l.documents.flatMap((d) => {
            const kept = library.documents[d.id];
            if (kept) return [{ ...d, url: kept.path.startsWith("/") ? kept.path : `/dokument/${kept.path}`, own: true, ...(kept.read === kept.hash ? { read: true, ...(kept.report ? { report: { ...kept.report, documentId: d.id } } : {}) } : {}) }];
            return d.url ? [d] : [];
          }),
          hero,
          roomCount: rooms,
          walk: known.map(({ media: ids, ...room }) => ({ ...room, pictures: some(ids.map((id) => picture(l, id))) })).filter((r) => r.pictures.length),
          surroundings: some(surroundings.map((id) => picture(l, id))),
          plan: plan && picture(l, plan.id),
          ...(Object.keys(directed).length ? { direction: directed } : {}),
          ...(chosen.length ? { shots: chosen } : {}),
          ...(tall || wide ? { films: { ...(tall ? { tall } : {}), ...(wide ? { wide } : {}) } } : {}),
        },
      ];
    })
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.address.localeCompare(b.address, "sv"));

  const imported = library.stores.find((s) => s.source !== OWN);
  return { homes, syncedAt: imported?.syncedAt, agent: buildAgent(library), entrance: buildEntrance(homes, pictures, entrance), ...(library.guide ? { guide: library.guide } : {}) };
}

/** The label of the version first, and then what Adam has written about a picture that was altered before it came here. */
export const alteredWords = (label: string | undefined, own: string | undefined) => [label, own].filter(Boolean).join("; ");

function buildAgent({ stores, media, profile }: Library): AgentView | undefined {
  const source = stores.find((s) => s.agent)?.agent;
  if (!source) return undefined;
  const { portraitUrl: _p, ...agent } = { ...source, ...profile?.set };
  const portrait = (profile?.portrait && media[profile.portrait]) || media.agent;
  return {
    ...agent,
    portrait: portrait && { id: "agent", alt: agent.name, ...portrait, blur: "" },
    // A client's words are never shown before the client has said yes.
    quotes: (profile?.quotes ?? []).filter((q) => q.consentAt).map(({ id, text, author }) => ({ id, text, author })),
  };
}

/** Undefined when a home in the entrance is gone. The start page then opens straight on the list. */
function buildEntrance(homes: Home[], pictures: Map<string, Picture>, e: Entrance): EntranceView | undefined {
  const homeOf = (id: string) => homes.find((h) => h.id === id);
  const lights = Object.entries(e.lights).map(([k, shot]) => {
    const home = homeOf(shot.listing);
    const p = pictures.get(shot.media);
    return home && p ? [k, { picture: p, focus: shot.focus, zoom: shot.zoom, place: home.address }] : undefined;
  });
  const home = homeOf(e.threshold.listing);
  const from = pictures.get(e.threshold.from);
  const to = pictures.get(e.threshold.to);
  if (lights.some((l) => !l) || !home || !from || !to) return undefined;
  return {
    lights: Object.fromEntries(lights as [string, unknown][]) as EntranceView["lights"],
    threshold: { home: summarize(home), from, to, door: e.threshold.door, toFocus: e.threshold.toFocus },
    rooms: e.rooms.flatMap((r) => {
      const front = pictures.get(r.front);
      const back = pictures.get(r.back);
      return front && back ? [{ front, back, facts: r.facts }] : [];
    }),
  };
}

export const cardsOf = (portal: Portal): Cards => ({ ...portal, homes: portal.homes.map(summarize) });

export function summarize(h: Home): HomeSummary {
  const { id, slug, status, headline, address, area, city, municipality, position, price, monthlyFee, livingArea, roomCount, floor, floors, builtYear, energyClass, hero, heroFocus, mandatoryExtras, balcony, patio, elevator, netDebt, operatingCost } = h;
  const leads = h.walk.map((r) => r.pictures[0]!).filter((p) => p.id !== hero.id && p.width > p.height);
  return { id, slug, status, headline, address, area, city, municipality, position, price, monthlyFee, livingArea, roomCount, floor, floors, builtYear, energyClass, hero, heroFocus, mandatoryExtras, balcony, patio, elevator, netDebt, operatingCost, gallery: [hero, ...leads].slice(0, 6), ...(h.locked ? { locked: h.locked } : {}), ...(h.early === undefined ? {} : { early: h.early }) };
}
