"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Home, Picture } from "@ljuset/domain";
import { Icon } from "@/components/Icon";
import { useReducedMotion } from "@/lib/hooks";
import { srcOf, srcSetOf } from "@/lib/src";
import { jump } from "@/lib/jump";
import { useWords } from "@/lib/words";
import css from "./Film.module.css";

const SECONDS = 5;
const PER_ROOM = 2;

interface Shot {
  picture: Picture;
  /** Index of the chapter: the opening, then every room, then what is around the building. */
  chapter: number;
}
const wide = (p: Picture) => p.width > p.height;

/** The home as a film: the camera moves through the rooms in the order one walks, and the visitor holds the pause. */
export function Film({ home }: { home: Home }) {
  const { say } = useWords();
  const t = say.home.film;
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [upright, setUpright] = useState(false);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);

  const { chapters, shots } = useMemo(() => {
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
  const start = () => {
    setUpright(innerHeight > innerWidth);
    setAt(0);
    setPaused(false);
    setOpen(true);
    dialog.current?.showModal();
  };
  const go = useCallback((chapter: number) => setAt(chapter >= chapters.length ? shots.length : Math.max(0, shots.findIndex((s) => s.chapter === Math.max(0, chapter)))), [chapters.length, shots]);

  useEffect(() => {
    if (!open || still || over) return;
    const next = setTimeout(() => setAt((i) => i + 1), SECONDS * 1000);
    return () => clearTimeout(next);
  }, [open, still, over, at]);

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
    addEventListener("keydown", key);
    document.addEventListener("visibilitychange", away);
    return () => {
      removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", away);
    };
  }, [open, at, shots, shot.chapter, go]);

  return (
    <>
      <button type="button" className={css.play} onClick={start}>
        <Icon name="play" filled />
        {t.play}
      </button>
      <dialog ref={dialog} className={css.film} data-light="night" data-still={still} aria-label={t.label(home.address)} onClose={() => setOpen(false)}>
        {open && (
          <>
            <div className={css.stage} style={{ ["--seconds" as string]: `${SECONDS + 1.2}s` }}>
              {/* The shot before stays beneath while the next one comes in. */}
              {[at - 1, at].map((i) => {
                const s = shots[i];
                if (!s) return null;
                const { width: w, height: h } = s.picture;
                return (
                  <div key={i} className={css.shot} data-now={i === at}>
                    <img
                      src={srcOf(s.picture, 1600)}
                      srcSet={srcSetOf(s.picture)}
                      sizes={`max(100vw, ${Math.round((w / h) * 100)}vh)`}
                      alt={i === at ? s.picture.alt : ""}
                      style={{ aspectRatio: `${w} / ${h}` }}
                      data-pan={w / h > innerWidth / innerHeight ? "x" : "y"}
                      data-back={i % 2 === 1}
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
                    <i style={{ scale: `${done} 1`, transitionDuration: still || i !== shot.chapter ? "0s" : `${SECONDS}s` }} />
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
                    {say.home.walk.altered}: {shot.picture.altered.what}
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
