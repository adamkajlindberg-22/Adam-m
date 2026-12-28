"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { camera, PACE, usualMove, type Home, type Move, type Picture, type Placed, type Size } from "@ljuset/domain";
import { useAlteredWords } from "@/components/Altered";
import { Icon } from "@/components/Icon";
import { useReducedMotion } from "@/lib/hooks";
import { srcOf, srcSetOf } from "@/lib/src";
import { jump } from "@/lib/jump";
import { useWords } from "@/lib/words";
import { MadeFilm } from "./MadeFilm";
import css from "./Film.module.css";

const PER_ROOM = 2;

interface Shot {
  picture: Picture;
  /** Index of the chapter: the opening, then every room, then what is around the building. */
  chapter: number;
  /** Set when Adam has decided it. */
  move?: Move;
}
const style = (at: Placed, start: number) => `translate(${at.x}px, ${at.y}px) scale(${at.width / start})`;
const wide = (p: Picture) => p.width > p.height;

/** The film Adam has made, or else a film through the rooms that the page itself puts together. */
export function Film({ home }: { home: Home }) {
  return home.films ? <MadeFilm home={home} films={home.films} /> : <WalkFilm home={home} />;
}

/** The home as a film: the camera moves through the rooms in the order one walks, and the visitor holds the pause. */
function WalkFilm({ home }: { home: Home }) {
  const { say } = useWords();
  const t = say.home.film;
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState<Size>({ width: 16, height: 9 });
  const upright = frame.height > frame.width;
  const seconds = home.direction?.seconds ?? PACE.usual;
  const altered = useAlteredWords();
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);

  const { chapters, shots } = useMemo(() => {
    if (home.shots) {
      // The film as Adam has put it together. Pictures from the same room in a row share a chapter.
      const roomOf = (id: string) => home.walk.find((r) => r.pictures.some((p) => p.id === id))?.label ?? (home.surroundings.some((p) => p.id === id) ? say.home.place.surroundings : home.address);
      const chapters: { label: string; pictures: Picture[] }[] = [];
      const shots = home.shots.map(({ picture, move }): Shot => {
        const label = picture.id === home.hero.id ? home.address : roomOf(picture.id);
        if (chapters.at(-1)?.label !== label) chapters.push({ label, pictures: [] });
        chapters.at(-1)!.pictures.push(picture);
        return { picture, move, chapter: chapters.length - 1 };
      });
      return { chapters, shots };
    }
    // A tall screen takes tall pictures first, and a wide one wide pictures.
    const best = (pictures: Picture[], n: number) => {
      const chosen = new Set([...pictures].sort((a, b) => Number(wide(a) === upright) - Number(wide(b) === upright)).slice(0, n));
      return pictures.filter((p) => chosen.has(p));
    };
    const rooms = home.walk.map((r) => ({ label: r.label, pictures: best(r.pictures.filter((p) => p.id !== home.hero.id), PER_ROOM) })).filter((r) => r.pictures.length);
    const around = best(home.surroundings, PER_ROOM);
    const chapters = [{ label: home.address, pictures: [home.hero] }, ...rooms, ...(around.length ? [{ label: say.home.place.surroundings, pictures: around }] : [])];
    return { chapters, shots: chapters.flatMap((c, chapter) => c.pictures.map((picture): Shot => ({ picture, chapter }))) };
  }, [home, upright, say]);

  const over = at >= shots.length;
  const still = paused || reduced;
  const shot = shots[Math.min(at, shots.length - 1)]!;
  const measure = useCallback(() => {
    // The Studio shows the page in frames of their own size, so the window is the one the film is in.
    const { innerWidth: width, innerHeight: height } = dialog.current!.ownerDocument.defaultView ?? window;
    setFrame({ width, height });
  }, []);
  const start = () => {
    measure();
    setAt(0);
    setPaused(false);
    setOpen(true);
    dialog.current?.showModal();
  };
  const go = useCallback((chapter: number) => setAt(chapter >= chapters.length ? shots.length : Math.max(0, shots.findIndex((s) => s.chapter === Math.max(0, chapter)))), [chapters.length, shots]);

  useEffect(() => {
    if (!open || still || over) return;
    const next = setTimeout(() => setAt((i) => i + 1), seconds * 1000);
    return () => clearTimeout(next);
  }, [open, still, over, at, seconds]);

  useEffect(() => {
    if (!open) return;
    // The next picture is asked for while this one plays, so the film never waits.
    const next = shots[at + 1];
    if (next) Object.assign(new Image(), { sizes: "100vw", srcset: srcSetOf(next.picture), src: srcOf(next.picture, 1600) });
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(shot.chapter + 1);
      else if (e.key === "ArrowLeft") go(shot.chapter - 1);
      else if (e.key === " " && e.target === dialog.current) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    const away = () => document.hidden && setPaused(true);
    const view = dialog.current?.ownerDocument.defaultView ?? window;
    view.addEventListener("resize", measure);
    view.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", away);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", away);
    };
  }, [open, at, shots, shot.chapter, go, measure]);

  return (
    <>
      <button type="button" className={css.play} data-film onClick={start}>
        <Icon name="play" filled />
        {t.play}
      </button>
      <dialog ref={dialog} className={css.film} data-light="night" data-still={still} aria-label={t.label(home.address)} onClose={() => setOpen(false)}>
        {open && (
          <>
            <div className={css.stage} style={{ ["--seconds" as string]: `${seconds + 1.2}s` }}>
              {/* The shot before stays beneath while the next one comes in. */}
              {[at - 1, at].map((i) => {
                const s = shots[i];
                if (!s) return null;
                const { width: w, height: h } = s.picture;
                const [from, to] = camera(s.move ?? usualMove(s.picture, frame, i), s.picture, frame);
                return (
                  <div key={i} className={css.shot} data-now={i === at}>
                    <img
                      src={srcOf(s.picture, 1600)}
                      srcSet={srcSetOf(s.picture)}
                      sizes={`max(100vw, ${Math.round((w / h) * 100)}vh)`}
                      alt={i === at ? s.picture.alt : ""}
                      style={{ width: from.width, height: (from.width * h) / w, ["--from" as string]: style(from, from.width), ["--to" as string]: style(to, from.width), ["--rest" as string]: style({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, width: (from.width + to.width) / 2 }, from.width) }}
                    />
                  </div>
                );
              })}
            </div>
            <ol className={css.chapters} aria-hidden="true">
              {chapters.map((c, i) => {
                const first = shots.findIndex((s) => s.chapter === i);
                const done = Math.min(1, Math.max(0, (at + (still ? 0 : 1) - first) / c.pictures.length));
                return (
                  <li key={i} onClick={() => go(i)}>
                    <i style={{ scale: `${done} 1`, transitionDuration: still || i !== shot.chapter ? "0s" : `${seconds}s` }} />
                  </li>
                );
              })}
            </ol>
            {over ? (
              <div className={css.end}>
                <h2>{t.end}</h2>
                <p className="lead">{home.address}</p>
                <div>
                  <a
                    href="#visning"
                    className="action"
                    onClick={(e) => {
                      dialog.current?.close();
                      jump(e, "visning");
                    }}
                  >
                    {t.book}
                  </a>
                  <button type="button" className="quiet" onClick={() => setAt(0)}>
                    <Icon name="again" />
                    {t.again}
                  </button>
                </div>
              </div>
            ) : (
              <div className={css.bar}>
                <p key={shot.chapter} aria-live="polite" className={css.room}>
                  {chapters[shot.chapter]!.label}
                </p>
                {shot.picture.altered && (
                  <p className={css.altered}>
                    {altered(shot.picture)}
                  </p>
                )}
                <div className={css.buttons}>
                  <button type="button" onClick={() => go(shot.chapter - 1)} disabled={shot.chapter === 0} aria-label={t.previous}>
                    <Icon name="left" />
                  </button>
                  {!reduced && (
                    <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? t.resume : t.pause}>
                      <Icon name={paused ? "play" : "pause"} filled={paused} />
                    </button>
                  )}
                  <button type="button" onClick={() => (reduced ? setAt(at + 1) : go(shot.chapter + 1))} aria-label={t.next}>
                    <Icon name="right" />
                  </button>
                </div>
              </div>
            )}
            <button type="button" className={css.close} onClick={() => dialog.current?.close()} aria-label={t.close}>
              <Icon name="close" />
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
