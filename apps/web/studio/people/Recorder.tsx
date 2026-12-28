"use client";
import { useEffect, useRef, useState } from "react";
import type { Voice } from "@ljuset/domain";
import { VoicePlayer } from "@/client/Voice";
import { useStudio, useStudioWords } from "../context";
import css from "../Studio.module.css";

const MOST = 180;
/** What both iPhones and Android phones can play comes first. */
const TYPES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];

/** Records a message to one client. The microphone is only on while the red mark shows. */
export function Recorder({ client, voice, onChange }: { client: string; voice?: Voice; onChange: (voice?: Voice) => void }) {
  const { voice: keep, gateway, busy } = useStudio();
  const { p } = useStudioWords();
  const words = p.voice;
  const [seconds, setSeconds] = useState<number>();
  const [take, setTake] = useState<{ blob: Blob; url: string; seconds: number }>();
  const [problem, setProblem] = useState<"denied" | "none">();
  const recorder = useRef<MediaRecorder>(undefined);
  const drop = () => {
    if (take) URL.revokeObjectURL(take.url);
    setTake(undefined);
  };
  useEffect(() => () => void (recorder.current?.state === "recording" && recorder.current.stop()), []);

  async function start() {
    setProblem(undefined);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return setProblem("none");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
    if (!stream) return setProblem("denied");
    drop();
    const type = TYPES.find((x) => MediaRecorder.isTypeSupported(x));
    const made = (recorder.current = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 64_000 }));
    const parts: Blob[] = [];
    const began = Date.now();
    const length = () => Math.min(MOST, (Date.now() - began) / 1000);
    const clock = setInterval(() => {
      setSeconds(Math.floor(length()));
      if (length() >= MOST) made.stop();
    }, 250);
    made.ondataavailable = (e) => void parts.push(e.data);
    made.onstop = () => {
      clearInterval(clock);
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(parts, { type: made.mimeType.split(";")[0] });
      setSeconds(undefined);
      if (blob.size) setTake({ blob, url: URL.createObjectURL(blob), seconds: Math.round(length() * 10) / 10 });
    };
    setSeconds(0);
    made.start(1000);
  }
  if (seconds !== undefined) {
    return (
      <div className={css.recorder} data-on="">
        <p role="status">{words.recording(seconds)}</p>
        <button type="button" className={css.second} onClick={() => recorder.current?.stop()}>
          {words.stop}
        </button>
      </div>
    );
  }
  return (
    <div className={css.recorder}>
      {take ? (
        <>
          <VoicePlayer src={take.url} seconds={take.seconds} label={words.listen} length={words.seconds} />
          <button
            type="button"
            className={css.second}
            disabled={busy}
            onClick={async () => {
              const file = await keep(client, take.blob);
              if (file) (onChange({ file, seconds: take.seconds }), drop());
            }}
          >
            {words.keep}
          </button>
          <button type="button" className={css.small} onClick={drop}>
            {words.drop}
          </button>
        </>
      ) : (
        <>
          {voice && <VoicePlayer src={gateway.file(voice.file)} seconds={voice.seconds} label={words.listen} length={words.seconds} />}
          <button type="button" className={css.second} onClick={start}>
            {voice ? words.again : words.record}
          </button>
          {voice ? (
            <button type="button" className={css.small} onClick={() => onChange(undefined)}>
              {words.drop}
            </button>
          ) : (
            <span className="soft">{words.most}</span>
          )}
        </>
      )}
      {problem && (
        <p className={css.error} role="alert">
          {words[problem]}
        </p>
      )}
    </div>
  );
}
