"use client";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { Icon } from "@/components/Icon";
import { useStudioWords } from "../../context";
import { draw, filmLetters, type Reel, type Seen } from "./draw";
import { isClip, openPicture, type Source } from "./make";
import css from "../Films.module.css";

export interface Player {
  play(from?: number): void;
  pause(): void;
  /** Goes to a time without playing. */
  show(t: number): void;
  now(): number;
}
/** On the screen the film is drawn at half its size, which a phone keeps up with. */
const HALF = 0.5;
export const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The film as it will be, played with the voice. */
export function Screen({ reel, sources, voice, silent, ref }: { reel: Reel; sources: Source[]; voice?: AudioBuffer; /** While someone records, the old recording is not heard. */ silent?: boolean; ref: React.Ref<Player> }) {
  const { locale } = useStudioWords();
  const { film: w } = workshopTexts(locale);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pictures = useRef(new Map<string, Seen | "coming">());
  const clips = useRef(new Map<File, HTMLVideoElement>());
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const t = useRef(0);
  const latest = useRef({ reel, sources, voice, silent });
  latest.current = { reel, sources, voice, silent };
  const running = useRef<{ stop(): void }>(undefined);

  const seen = useCallback((i: number): Seen | undefined => {
    const s = latest.current.sources[i];
    if (!s) return undefined;
    if (!isClip(s)) {
      const p = pictures.current.get(s.src);
      return p === "coming" ? undefined : p;
    }
    const video = clips.current.get(s.file);
    return video && video.readyState > 1 ? { image: video, width: video.videoWidth, height: video.videoHeight } : undefined;
  }, []);
  const paint = useCallback(() => {
    const pen = canvas.current?.getContext("2d", { alpha: false });
    if (!pen) return;
    pen.setTransform(HALF, 0, 0, HALF, 0, 0);
    pen.imageSmoothingQuality = "high";
    draw(pen, latest.current.reel, t.current, seen);
  }, [seen]);

  /** The clips follow the clock of the film: the one that is seen plays, and the others wait at their beginning. */
  const follow = useCallback((playing: boolean) => {
    latest.current.sources.forEach((s, i) => {
      if (!isClip(s)) return;
      const video = clips.current.get(s.file);
      const line = latest.current.reel.line.scenes[i];
      if (!video || !line) return;
      const inside = t.current >= line.from && t.current < line.to + 0.8;
      const want = s.from + Math.max(0, t.current - line.from);
      if (Math.abs(video.currentTime - want) > (playing && inside ? 0.4 : 0.05)) video.currentTime = want;
      if (playing && inside) void video.play().catch(() => {});
      else video.pause();
    });
  }, []);

  const pause = useCallback(() => {
    running.current?.stop();
    running.current = undefined;
    follow(false);
    setOn(false);
    setAt(t.current);
  }, [follow]);
  const show = useCallback(
    (to: number) => {
      pause();
      t.current = Math.min(Math.max(0, to), latest.current.reel.line.total);
      setAt(t.current);
      follow(false);
      paint();
    },
    [pause, follow, paint],
  );
  const play = useCallback(
    (from?: number) => {
      running.current?.stop();
      const { total } = latest.current.reel.line;
      const start = from ?? (t.current >= total - 0.05 ? 0 : t.current);
      const { voice: sound, silent: hush } = latest.current;
      let clock = () => performance.now() / 1000;
      let audio: AudioContext | undefined;
      if (sound && !hush && start < sound.duration) {
        audio = new AudioContext();
        const node = new AudioBufferSourceNode(audio, { buffer: sound });
        node.connect(audio.destination);
        node.start(0, start);
        const a = audio;
        clock = () => a.currentTime;
      }
      const zero = clock();
      let frame = 0;
      let last = -1;
      const step = () => {
        t.current = start + clock() - zero;
        if (t.current >= total) {
          t.current = total;
          paint();
          return pause();
        }
        paint();
        follow(true);
        // The line under the film does not need to move sixty times a second.
        if (Math.floor(t.current * 5) !== last) setAt(((last = Math.floor(t.current * 5)), t.current));
        frame = requestAnimationFrame(step);
      };
      running.current = { stop: () => (cancelAnimationFrame(frame), void audio?.close()) };
      setOn(true);
      step();
    },
    [paint, pause, follow],
  );
  useImperativeHandle(ref, () => ({ play, pause, show, now: () => t.current }), [play, pause, show]);
  useEffect(() => () => running.current?.stop(), []);

  // Whatever is changed is seen at once, and pictures come in as they are needed.
  useEffect(() => {
    let here = true;
    const files = new Set(sources.filter(isClip).map((s) => s.file));
    for (const [file, video] of clips.current) if (!files.has(file)) (URL.revokeObjectURL(video.src), clips.current.delete(file));
    for (const file of files)
      if (!clips.current.has(file)) {
        const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: URL.createObjectURL(file) });
        video.onseeked = video.onloadeddata = () => !running.current && paint();
        clips.current.set(file, video);
      }
    void (async () => {
      await filmLetters();
      if (here) paint();
      for (const s of sources) {
        if (isClip(s) || pictures.current.has(s.src)) continue;
        pictures.current.set(s.src, "coming");
        const p = await openPicture(s, { width: reel.frame.width * HALF, height: reel.frame.height * HALF }).catch(() => undefined);
        if (p) pictures.current.set(s.src, p);
        else pictures.current.delete(s.src);
        if (here && !running.current) paint();
      }
    })();
    if (!running.current) {
      t.current = Math.min(t.current, reel.line.total);
      follow(false);
      paint();
    }
    return () => void (here = false);
  }, [reel, sources, paint, follow]);
  useEffect(() => {
    const [shelf, players] = [pictures.current, clips.current];
    return () => {
      for (const p of shelf.values()) if (p !== "coming" && p.image instanceof ImageBitmap) p.image.close();
      for (const v of players.values()) (v.pause(), URL.revokeObjectURL(v.src));
      shelf.clear();
      players.clear();
    };
  }, []);

  const { width, height } = reel.frame;
  const total = reel.line.total;
  return (
    <div className={css.player}>
      <canvas ref={canvas} width={width * HALF} height={height * HALF} data-upright={height > width || undefined} role="img" aria-label={w.screen(reel.address)} onClick={() => (on ? pause() : play())} />
      <div className={css.controls}>
        <button type="button" onClick={() => (on ? pause() : play())} aria-label={on ? w.pause : w.play}>
          <Icon name={on ? "pause" : "play"} filled={!on} />
        </button>
        <input type="range" min={0} max={total} step={0.1} value={Math.min(at, total)} aria-label={w.place} aria-valuetext={w.placeAt(time(at), time(total))} style={{ "--part": total ? at / total : 0 } as React.CSSProperties} onChange={(e) => show(Number(e.target.value))} />
        <span className={css.time}>
          {time(at)} / {time(total)}
        </span>
      </div>
    </div>
  );
}
