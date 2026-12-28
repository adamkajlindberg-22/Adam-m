"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Picture } from "@ljuset/domain";
import { Altered, useAlteredWords } from "./Altered";
import { Compare } from "./Compare";
import { Icon } from "./Icon";
import { Photo } from "./Photo";
import { useWords } from "@/lib/words";
import css from "./Gallery.module.css";

const Open = createContext<(id: string) => void>(() => {});
export const useGallery = () => useContext(Open);

/** A slider only makes sense when both show the same thing. After a crop or a straightening the original is shown by itself. */
export const canCompare = (p?: Picture): p is Picture => !!p?.altered?.original && Math.abs(p.altered.original.width / p.altered.original.height / (p.width / p.height) - 1) < 0.01;

/** One viewer for all pictures of a home, in the order one walks through it. */
export function Gallery({ pictures, children, foot }: { pictures: Picture[]; children: ReactNode; foot?: (picture: Picture) => ReactNode }) {
  const { say } = useWords();
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState<number>();
  const [original, setOriginal] = useState(false);
  const picture = at === undefined ? undefined : pictures[at];
  const first = picture?.altered?.original;
  const alike = canCompare(picture);
  const comparing = original && alike;
  const shown = original && first && !alike ? first : picture;
  const altered = useAlteredWords()(picture);

  const open = useCallback(
    (id: string) => {
      const i = pictures.findIndex((p) => p.id === id);
      if (i < 0) return;
      setOriginal(false);
      setAt(i);
      dialog.current?.showModal();
    },
    [pictures],
  );
  const go = useCallback(
    (step: number) => {
      setOriginal(false);
      setAt((i) => (i === undefined ? i : (i + step + pictures.length) % pictures.length));
    },
    [pictures.length],
  );

  useEffect(() => {
    if (at === undefined) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).matches("input, textarea")) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [at, go]);

  const from = useRef<number>(undefined);
  return (
    <Open.Provider value={open}>
      {children}
      <dialog ref={dialog} className={css.viewer} data-light="night" aria-label={picture?.alt} onClose={() => setAt(undefined)}>
        {picture && shown && (
          <>
            <div
              className={css.stage}
              onPointerDown={(e) => (from.current = comparing ? undefined : e.clientX)}
              onPointerUp={(e) => {
                const moved = e.clientX - (from.current ?? e.clientX);
                if (Math.abs(moved) > 48) go(moved < 0 ? 1 : -1);
              }}
            >
              {comparing ? (
                <div className={css.both} style={{ "--ratio": picture.width / picture.height } as CSSProperties}>
                  <Compare words={say.home.walk} before={<Photo picture={first!} sizes="100vw" priority />} after={<Photo picture={picture} sizes="100vw" priority alt="" />} />
                </div>
              ) : (
                <Photo key={shown.id} picture={shown} sizes="100vw" priority />
              )}
            </div>
            <div className={css.bar}>
              <p aria-live="polite">
                <span className={css.count}>{say.gallery.count(at! + 1, pictures.length)}</span> {shown.alt}
              </p>
              {altered && (
                <p className={css.altered}>
                  {altered}
                  {first && (
                    <button type="button" className="quiet" aria-pressed={original} onClick={() => setOriginal(!original)}>
                      {alike ? say.home.walk.compare : say.home.walk.original}
                    </button>
                  )}
                </p>
              )}
              {foot && (
                <div key={picture.id} className={css.foot}>
                  {foot(picture)}
                </div>
              )}
              <div className={css.buttons}>
                <button type="button" onClick={() => go(-1)} aria-label={say.gallery.previous}>
                  <Icon name="left" />
                </button>
                <button type="button" onClick={() => go(1)} aria-label={say.gallery.next}>
                  <Icon name="right" />
                </button>
              </div>
            </div>
            <button type="button" className={css.close} onClick={() => dialog.current?.close()} aria-label={say.gallery.close}>
              <Icon name="close" />
            </button>
          </>
        )}
      </dialog>
    </Open.Provider>
  );
}

/** A picture that can be enlarged. An altered picture always carries its label. */
export function Zoomable({ picture, sizes, className }: { picture: Picture; sizes: string; className?: string }) {
  const { say } = useWords();
  const open = useGallery();
  return (
    <button type="button" className={`${css.zoomable} ${className ?? ""}`} onClick={() => open(picture.id)} aria-label={say.home.walk.open(picture.alt)}>
      <Photo picture={picture} sizes={sizes} alt="" />
      <Altered picture={picture} place="left" />
    </button>
  );
}
