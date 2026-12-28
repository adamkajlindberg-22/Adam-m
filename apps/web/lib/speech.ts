"use client";
import type { Dictate } from "@/client/gateway";

interface Heard {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  processLocally?: boolean;
  onresult: ((e: Heard) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type Maker = { new (): Recognition; available?(o: { langs: string[]; processLocally: boolean }): Promise<string> };
const maker = (): Maker | undefined => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canSpeak = () => typeof window !== "undefined" && !!maker();

/** The browser's own speech to text. Where it can be done in the device itself, that is what is asked for. */
export const dictate: Dictate = ({ locale, heard, ended }) => {
  const Made = maker()!;
  const lang = locale === "sv" ? "sv-SE" : "en-GB";
  const listener = new Made();
  let failed = false;
  let stopped = false;
  listener.lang = lang;
  listener.interimResults = true;
  listener.continuous = false;
  listener.onresult = (e) => {
    const all = Array.from(e.results);
    heard(all.map((r) => r[0]?.transcript ?? "").join(" ").trim(), all.every((r) => r.isFinal));
  };
  listener.onerror = (e) => void (failed = e.error !== "no-speech" && e.error !== "aborted");
  listener.onend = () => ended(failed);
  const begin = () => {
    if (stopped) return ended(false);
    try {
      listener.start();
    } catch {
      ended(true);
    }
  };
  if (Made.available) {
    Made.available({ langs: [lang], processLocally: true })
      .then((state) => void (state === "available" && (listener.processLocally = true)), () => {})
      .finally(begin);
  } else begin();
  return () => {
    stopped = true;
    listener.stop();
  };
};
