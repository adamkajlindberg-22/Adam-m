"use client";
import { useEffect, useRef, useState } from "react";

/** What both iPhones and Android phones can play comes first. */
const TYPES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
export interface Take {
  blob: Blob;
  url: string;
  seconds: number;
}

/** Records through the microphone, which is only on while `seconds` counts. */
export function useRecording(most: number, bitrate = 64_000) {
  const [seconds, setSeconds] = useState<number>();
  const [take, setTake] = useState<Take>();
  const [problem, setProblem] = useState<"denied" | "none">();
  const recorder = useRef<MediaRecorder>(undefined);
  const drop = () => {
    if (take) URL.revokeObjectURL(take.url);
    setTake(undefined);
  };
  useEffect(() => () => void (recorder.current?.state === "recording" && recorder.current.stop()), []);

  /** Resolves to true when the microphone is on. */
  async function start(): Promise<boolean> {
    setProblem(undefined);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return (setProblem("none"), false);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
    if (!stream) return (setProblem("denied"), false);
    drop();
    const type = TYPES.find((x) => MediaRecorder.isTypeSupported(x));
    const made = (recorder.current = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: bitrate }));
    const parts: Blob[] = [];
    const began = Date.now();
    const length = () => Math.min(most, (Date.now() - began) / 1000);
    const clock = setInterval(() => {
      setSeconds(Math.floor(length()));
      if (length() >= most) made.stop();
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
    return true;
  }
  return { seconds, take, problem, start, stop: () => recorder.current?.stop(), drop };
}
