"use client";
import { useEffect, useRef, useState } from "react";
import { captionsFile, type FilmView, type Home } from "@ljuset/domain";
import { Icon } from "@/components/Icon";
import { useReducedMotion } from "@/lib/hooks";
import { jump } from "@/lib/jump";
import { filmSrc, srcOf } from "@/lib/src";
import { useWords } from "@/lib/words";
import css from "./Film.module.css";

/** The film Adam has made. A phone gets the tall one and a computer the wide one, if there are both. */
export function MadeFilm({ home, films }: { home: Home; films: NonNullable<Home["films"]> }) {
  const { say, locale } = useWords();
  const t = say.home.film;
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [film, setFilm] = useState<FilmView>();
  const [over, setOver] = useState(false);
  const [captions, setCaptions] = useState<{ lang: "sv" | "en"; src: string }[]>([]);

  const start = () => {
    const { innerWidth, innerHeight } = dialog.current!.ownerDocument.defaultView ?? window;
    setFilm(innerHeight > innerWidth ? (films.tall ?? films.wide) : (films.wide ?? films.tall));
    setOver(false);
    dialog.current!.showModal();
  };
  useEffect(() => {
    if (!film?.cues.length) return setCaptions([]);
    const made = (["sv", "en"] as const).filter((l) => l === "sv" || film.cues.some((c) => c.en)).map((lang) => ({ lang, src: URL.createObjectURL(new Blob([captionsFile(film.cues, lang)], { type: "text/vtt" })) }));
    setCaptions(made);
    return () => made.forEach((c) => URL.revokeObjectURL(c.src));
  }, [film]);
  const mine = captions.some((c) => c.lang === locale) ? locale : "sv";
  const label = film?.altered?.map((a) => `${a.ai ? say.home.walk.alteredByAi : say.home.walk.altered}: ${a.what}`).join(". ");

  return (
    <>
      <button type="button" className={css.play} data-film onClick={start}>
        <Icon name="play" filled />
        {t.play}
      </button>
      <dialog ref={dialog} className={css.film} data-light="night" data-made aria-label={t.label(home.address)} onClose={() => setFilm(undefined)}>
        {film && (
          <>
            <div className={css.made}>
              {label && <p className={css.madeLabel}>{label}</p>}
              <video ref={video} key={film.id} src={filmSrc(film.path)} poster={srcOf(home.hero, 960)} controls playsInline autoPlay={!reduced} preload="metadata" onEnded={() => setOver(true)} onPlay={() => setOver(false)}>
                {captions.map((c) => (
                  <track key={c.src} kind={c.lang === "sv" ? "captions" : "subtitles"} srcLang={c.lang} src={c.src} label={c.lang === "sv" ? "Svenska" : "English"} default={c.lang === mine && !(film.drawn && mine === "sv")} />
                ))}
              </video>
            </div>
            {over && (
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
                  <button type="button" className="quiet" onClick={() => void video.current?.play()}>
                    <Icon name="again" />
                    {t.again}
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
