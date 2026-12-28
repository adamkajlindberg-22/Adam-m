"use client";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import css from "./Voice.module.css";

/** One message from Adam's own mouth. Nothing sounds until the client asks for it. */
export function VoicePlayer({ src, label, seconds, length }: { src: string; label: string; seconds: number; length: (n: number) => string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  return (
    <div className={css.voice}>
      <button type="button" aria-pressed={on} onClick={() => (on ? audio.current!.pause() : void audio.current!.play().catch(() => setOn(false)))}>
        <Icon name={on ? "pause" : "play"} filled={!on} />
        <span>{label}</span>
      </button>
      <span className={css.line} aria-hidden="true">
        <i style={{ scale: `${seconds ? Math.min(1, at / seconds) : 0} 1` }} />
      </span>
      <span className="soft">{length(Math.max(1, Math.round(seconds)))}</span>
      <audio ref={audio} src={src} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => (setOn(false), setAt(0))} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} />
    </div>
  );
}
