"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Picture } from "@ljuset/domain";
import { Icon } from "./Icon";
import { Photo } from "./Photo";
import { useWords } from "@/lib/words";
import css from "./Gallery.module.css";

const Open = createContext<(id: string) => void>(() => {});
export const useGallery = () => useContext(Open);

/** One viewer for all pictures of a home, in the order one walks through it. */
export function Gallery({ pictures, children }: { pictures: Picture[]; children: ReactNode }) {
  const { say } = useWords();
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState<number>();
  const [original, setOriginal] = useState(false);
  const picture = at === undefined ? undefined : pictures[at];
  const shown = original && picture?.altered?.original ? picture.altered.original : picture;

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
              onPointerDown={(e) => (from.current = e.clientX)}
              onPointerUp={(e) => {
                const moved = e.clientX - (from.current ?? e.clientX);
                if (Math.abs(moved) > 48) go(moved < 0 ? 1 : -1);
              }}
            >
              <Photo key={shown.id} picture={shown} sizes="100vw" priority />
            </div>
            <div className={css.bar}>
              <p aria-live="polite">
                <span className={css.count}>{say.gallery.count(at! + 1, pictures.length)}</span> {shown.alt}
              </p>
              {picture.altered && (
                <p className={css.altered}>
                  {say.home.walk.altered}: {picture.altered.what}
                  {picture.altered.original && (
                    <button type="button" className="quiet" aria-pressed={original} onClick={() => setOriginal(!original)}>
                      {say.home.walk.original}
                    </button>
                  )}
                </p>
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
      {picture.altered && <span className={css.label}>{say.home.walk.altered}</span>}
    </button>
  );
}
