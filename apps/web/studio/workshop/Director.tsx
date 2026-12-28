"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { MOVES, PACE, suggestShots, versionInUse, type DirectedShot, type Direction, type LightPhase, type Move, type RoomScene } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { Icon } from "@/components/Icon";
import { useLight } from "@/lib/light-store";
import { HomeView } from "@/views/HomeView";
import { useStudio, useStudioWords } from "../context";
import { previewed } from "../previewed";
import { Thumb } from "../Thumb";
import { useDraft } from "../useDraft";
import studio from "../Studio.module.css";
import { Choice, Order, Slider } from "./controls";
import { Frame, type Screen } from "./Frames";
import { SaveBar } from "./SaveBar";
import css from "./Director.module.css";

const WIDE = "(min-width: 64rem)";
const useWide = () =>
  useSyncExternalStore(
    (l) => {
      const q = matchMedia(WIDE);
      q.addEventListener("change", l);
      return () => q.removeEventListener("change", l);
    },
    () => matchMedia(WIDE).matches,
    () => true,
  );
const LIGHTS = ["dawn", "day", "dusk", "night"] as const satisfies readonly LightPhase[];
type Part = "opening" | "rooms" | "film";
const PARTS: Part[] = ["opening", "rooms", "film"];
/** Where the page is looked at while a part is worked on. */
const PLACE: Record<Part, string | undefined> = { opening: undefined, rooms: "rummen", film: undefined };

/** Order, light and movement in the presentation, with the page itself beside it on a phone and on a computer. */
export function Director({ id }: { id: string }) {
  const { library, href } = useStudio();
  const { t, locale } = useStudioWords();
  const { director: w } = workshopTexts(locale);
  const work = useDraft(id);
  const { record, draft, onEdit } = work;
  const { edit } = draft;
  const [part, setPart] = useState<Part>("opening");
  const [screen, setScreen] = useState<Screen>("phone");
  const [again, setAgain] = useState(0);
  const wide = useWide();
  const sun = useLight()?.phase ?? "day";
  const pages = useRef<HTMLDivElement>(null);
  const now = useRef(new Date().toISOString());

  const media = [...(record?.stored.listing.media ?? []), ...(edit.pictures ?? [])].filter((m) => m.kind === "photo" && library.media[m.id]);
  const name = (m: string) => edit.alt?.[m] ?? media.find((x) => x.id === m)?.caption ?? w.picture;
  const shownAs = (m: string) => versionInUse(library, edit.versions, m)?.id ?? m;
  const hero = edit.hero && media.some((m) => m.id === edit.hero) ? edit.hero : media[0]?.id;
  const direction = edit.direction ?? {};
  const direct = (next: Direction) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as Direction;
    onEdit({ ...edit, direction: Object.keys(clean).length ? clean : undefined });
  };

  const portal = previewed(library, id, draft, locale);
  const home = portal.homes[0];
  const pagesOf = () => [...(pages.current?.querySelectorAll("iframe") ?? [])].map((f) => f.contentDocument!);
  const look = (next: Part) => {
    setPart(next);
    const place = PLACE[next];
    for (const page of pagesOf()) place ? page.getElementById(place)?.scrollIntoView({ behavior: "smooth" }) : page.defaultView?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const play = () => {
    for (const page of pagesOf()) page.querySelector<HTMLElement>("[data-film]")?.click();
  };

  return (
    <>
      <p className={studio.up}>
        <a href={href(`hem-${id}`)} className="quiet">
          {w.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{w.title}</h1>
      <p className="soft">{record?.stored.listing.address}</p>
      {!home ? (
        <p>{t.homes.noPicture}</p>
      ) : (
        <div className={css.room}>
          <div className={css.stage}>
            <div ref={pages} className={css.screens} data-shown={screen}>
              {(wide ? (["desktop", "phone"] as const) : [screen]).map((s) => (
                <Frame key={s} screen={s} name={w.screens[s]} light={direction.light ?? sun}>
                  {/* The Studio keeps its own light, so the page's is set on the frame and not in the page. */}
                  <HomeView key={again} home={{ ...home, position: undefined, films: undefined, direction: { ...home.direction, light: undefined } }} agent={portal.agent} syncedAt={portal.syncedAt} now={now.current} />
                </Frame>
              ))}
            </div>
            <div className={css.under}>
              {!wide && <Choice<Screen> name={w.screen} options={(["phone", "desktop"] as const).map((s) => [s, w.screens[s]] as const)} value={screen} onChange={setScreen} />}
              <button type="button" className={studio.small} onClick={() => (part === "film" ? play() : (setAgain(again + 1), look(part)))}>
                {part === "film" ? w.play : w.again}
              </button>
            </div>
          </div>

          <div className={css.side}>
            <div className={css.tools} role="group" aria-label={w.title}>
              {PARTS.map((p) => (
                <button key={p} type="button" aria-pressed={p === part} onClick={() => look(p)}>
                  {w.parts[p]}
                </button>
              ))}
            </div>
            {part === "opening" && (
              <div className={css.panel}>
                <h2>{w.opening.light}</h2>
                <Choice name={w.opening.light} options={[["sun", w.opening.sun], ...LIGHTS.map((l) => [l, w.opening.lights[l]] as const)] as const} value={direction.light ?? "sun"} onChange={(v) => direct({ ...direction, light: v === "sun" ? undefined : v })} />
                <p className="soft">{w.opening.lightHint}</p>
                <h2>{w.opening.move}</h2>
                <Choice name={w.opening.move} options={MOVES.map((m) => [m, w.moves[m]] as const)} value={direction.opening ?? "still"} onChange={(v) => direct({ ...direction, opening: v === "still" ? undefined : v })} />
                <h2>{w.opening.picture}</h2>
                <Pick chosen={hero ? [hero] : []} media={media.map((m) => m.id)} name={name} shownAs={shownAs} onPick={(m) => onEdit({ ...edit, hero: m, ...(m === edit.hero ? {} : { heroFocus: undefined }) })} />
              </div>
            )}
            {part === "rooms" && <Rooms rooms={edit.rooms ?? []} name={name} shownAs={shownAs} onChange={(rooms) => onEdit({ ...edit, rooms })} homeId={id} />}
            {part === "film" && (
              <FilmPart
                direction={direction}
                onChange={direct}
                media={media.map((m) => m.id)}
                name={name}
                shownAs={shownAs}
                usual={PACE.usual}
                count={home.shots?.length}
                suggest={() => suggestShots({ hero, rooms: (edit.rooms ?? []).map((r) => r.media), surroundings: edit.surroundings ?? [] }, (m) => library.media[m])}
                next={href(`film-${id}`)}
              />
            )}
          </div>
        </div>
      )}
      <SaveBar work={work} id={id} />
    </>
  );
}

interface Naming {
  name(media: string): string;
  shownAs(media: string): string;
}

/** Pictures to choose among. */
export function Pick({ media, chosen, name, shownAs, onPick }: Naming & { media: string[]; chosen: string[]; onPick(media: string): void }) {
  return (
    <ul className={css.pick}>
      {media.map((m) => (
        <li key={m}>
          <button type="button" aria-pressed={chosen.includes(m)} onClick={() => onPick(m)}>
            <Thumb id={shownAs(m)} sizes="8rem" alt={name(m)} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Rooms({ rooms, name, shownAs, onChange, homeId }: Naming & { rooms: RoomScene[]; onChange(rooms: RoomScene[]): void; homeId: string }) {
  const { locale } = useStudioWords();
  const { href } = useStudio();
  const { director: w } = workshopTexts(locale);
  const [open, setOpen] = useState<string>();
  const [chosen, setChosen] = useState<string>();
  if (!rooms.length)
    return (
      <div className={css.panel}>
        <p>{w.rooms.none}</p>
        <a href={href(`hem-${homeId}.pictures`)} className="quiet">
          {w.rooms.toPictures}
        </a>
      </div>
    );
  const move = (room: RoomScene, by: number) => {
    const from = room.media.indexOf(chosen!);
    const next = [...room.media];
    next.splice(from + by, 0, ...next.splice(from, 1));
    onChange(rooms.map((r) => (r.id === room.id ? { ...r, media: next } : r)));
  };
  return (
    <div className={css.panel}>
      <p className="soft">{w.rooms.text}</p>
      <Order items={rooms} name={(r) => r.label} words={w.order} onChange={onChange}>
        {(room) => (
          <>
            <button type="button" className={css.roomName} aria-expanded={open === room.id} onClick={() => (setOpen(open === room.id ? undefined : room.id), setChosen(undefined))}>
              <Thumb id={shownAs(room.media[0] ?? "")} sizes="5rem" />
              <span>
                <strong>{room.label}</strong>
                <span className="soft">{w.rooms.count(room.media.length)}</span>
              </span>
            </button>
            {open === room.id && (
              <div className={css.inRoom}>
                <Pick media={room.media} chosen={chosen ? [chosen] : []} name={name} shownAs={shownAs} onPick={(m) => setChosen(m === chosen ? undefined : m)} />
                {room.media.length > 1 && (
                  <p className={studio.choices}>
                    <button type="button" className={studio.second} disabled={!chosen || room.media[0] === chosen} onClick={() => move(room, -1)}>
                      {w.rooms.earlier}
                    </button>
                    <button type="button" className={studio.second} disabled={!chosen || room.media.at(-1) === chosen} onClick={() => move(room, 1)}>
                      {w.rooms.later}
                    </button>
                    {!chosen && <span className="soft">{w.rooms.pick}</span>}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </Order>
    </div>
  );
}

function FilmPart({ direction, onChange, media, name, shownAs, usual, count, suggest, next }: Naming & { direction: Direction; onChange(d: Direction): void; media: string[]; usual: number; count?: number; suggest(): DirectedShot[]; next: string }) {
  const { locale, format } = useStudioWords();
  const { director: w } = workshopTexts(locale);
  const [adding, setAdding] = useState(false);
  const { shots } = direction;
  const seconds = direction.seconds ?? usual;
  const put = (list: DirectedShot[]) => onChange({ ...direction, shots: list.length ? list : undefined });
  return (
    <div className={css.panel}>
      <Choice name={w.parts.film} options={[["rooms", w.film.follow], ["own", w.film.own]] as const} value={shots ? "own" : "rooms"} onChange={(v) => (v === "own" ? !shots && put(suggest()) : onChange({ ...direction, shots: undefined }))} />
      <p className="soft">{shots ? w.film.ownText : w.film.followText}</p>
      <Slider name={w.film.pace} value={seconds} min={PACE.fastest} max={PACE.slowest} step={0.5} unit=" s" onChange={(v) => onChange({ ...direction, seconds: v === usual ? undefined : v })} />
      {shots && (
        <>
          <p>{w.film.length(count ?? shots.length, format.decimal(Math.round((count ?? shots.length) * seconds)))}</p>
          <Order
            items={shots.map((s) => ({ ...s, id: s.media }))}
            name={(s) => name(s.media)}
            words={w.order}
            onChange={(list) => put(list.map(({ media: m, move }) => ({ media: m, move })))}
            extra={(s) => (
              <button type="button" aria-label={w.film.remove(name(s.media))} onClick={() => put(shots.filter((x) => x.media !== s.media))}>
                <Icon name="close" />
              </button>
            )}
          >
            {(s) => (
              <div className={css.shot}>
                <Thumb id={shownAs(s.media)} sizes="5rem" />
                <select aria-label={w.film.moveOf(name(s.media))} value={s.move} onChange={(e) => put(shots.map((x) => (x.media === s.media ? { ...x, move: e.target.value as Move } : x)))}>
                  {MOVES.map((m) => (
                    <option key={m} value={m}>
                      {w.moves[m]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Order>
          <button type="button" className={studio.second} aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? w.film.addDone : w.film.add}
          </button>
          {adding && <Pick media={media} chosen={shots.map((s) => s.media)} name={name} shownAs={shownAs} onPick={(m) => put(shots.some((s) => s.media === m) ? shots.filter((s) => s.media !== m) : [...shots, { media: m, move: shots.length % 2 ? "left" : "right" }])} />}
        </>
      )}
      <a href={next} className="quiet">
        {w.film.toWorkshop}
      </a>
    </div>
  );
}
