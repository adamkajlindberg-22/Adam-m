import type { Size } from "@ljuset/domain";
import { FADE } from "@ljuset/domain";
import { draw, filmLetters, sceneAt, type Reel, type Seen } from "./draw";

/** The packages that write a film are large, so they are fetched when a film is made. */
const tools = () => import("mediabunny");
export class FilmError extends Error {
  constructor(readonly why: "browser" | "sound" | "clip" | "picture") {
    super(why);
  }
}
export interface ClipFile {
  file: File;
  from: number;
  to: number;
}
/** Where a scene comes from: a picture with its address, or a clip. */
export type Source = { src: string; /** How much of the foot is a label that the film draws itself. */ foot: number } | ClipFile;
export const isClip = (s: Source): s is ClipFile => "file" in s;

const RATE = 30;
/** A picture as large as the film needs it, without the label at its foot: the film draws its own, where it cannot be cut off. */
export async function openPicture({ src, foot }: { src: string; foot: number }, frame: Size): Promise<Seen> {
  const image = new Image();
  image.src = src;
  await image.decode().catch(() => Promise.reject(new FilmError("picture")));
  const [w, h] = [image.naturalWidth, Math.round(image.naturalHeight * (1 - foot))];
  const need = Math.max(frame.width / w, frame.height / h) * 1.15;
  const size = need < 1 ? { resizeWidth: Math.round(w * need), resizeHeight: Math.round(h * need), resizeQuality: "high" as const } : {};
  const bitmap = await createImageBitmap(image, 0, 0, w, h, size);
  return { image: bitmap, width: bitmap.width, height: bitmap.height };
}

/** One clip read from front to back. */
async function openClip({ file, from, to }: ClipFile, frame: Size) {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await tools();
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  if (!track || !(await track.canDecode())) throw new FilmError("clip");
  const sink = new CanvasSink(track, { width: frame.width, height: frame.height, fit: "cover", poolSize: 3 });
  const start = await track.getFirstTimestamp();
  const pictures = sink.canvases(start + from, start + to + FADE);
  let now = await pictures.next();
  let next = now.done ? now : await pictures.next();
  return {
    /** The picture after `t` seconds of the clip. The last one stays when there are no more. */
    async at(t: number): Promise<Seen | undefined> {
      while (!next.done && next.value.timestamp <= start + from + t) [now, next] = [next, await pictures.next()];
      return now.done ? undefined : { image: now.value.canvas, ...frame };
    },
    close: () => void pictures.return?.(undefined),
  };
}

/** The voice as loud as a voice should be, whatever the microphone gave. */
export async function openVoice(blob: Blob): Promise<AudioBuffer> {
  const sound = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await blob.arrayBuffer());
  const one = new AudioBuffer({ length: sound.length, sampleRate: sound.sampleRate, numberOfChannels: 1 });
  const out = one.getChannelData(0);
  for (let c = 0; c < sound.numberOfChannels; c++) sound.getChannelData(c).forEach((v, i) => (out[i]! += v / sound.numberOfChannels));
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.001) for (let i = 0, up = Math.min(6, 0.89 / peak); i < out.length; i++) out[i]! *= up;
  return one;
}

export interface Making {
  reel: Reel;
  sources: Source[];
  voice?: AudioBuffer;
  title: string;
  /** What has been altered, for whoever opens the file and not only for whoever watches it. */
  comment?: string;
  /** The largest file that can be kept, in bytes. */
  most: number;
  signal: AbortSignal;
  onPart(part: number): void;
}
/** Draws every picture of the film and writes the file, here in the browser. */
export async function makeFilm({ reel, sources, voice, title, comment, most, signal, onPart }: Making): Promise<Blob> {
  const m = await tools();
  await filmLetters();
  const { frame, line } = reel;
  const quality = new m.Quality({ bitrate: Math.min(7e6, (most * 8 * 0.92) / line.total - 128e3) });
  const about = { ...frame, quality, frameRate: RATE };
  if (typeof VideoEncoder === "undefined") throw new FilmError("browser");
  const mp4 = !!(await m.getFirstEncodableVideoCodec(["avc"], about));
  const picture = mp4 ? "avc" : await m.getFirstEncodableVideoCodec(["vp9", "vp8"], about);
  if (!picture) throw new FilmError("browser");
  const sound = { numberOfChannels: 1, sampleRate: 48_000, quality: new m.Quality({ bitrate: 128e3 }) };
  if (voice && mp4 && !(await m.canEncodeAudio("aac", sound))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  const spoken = voice && (await m.getFirstEncodableAudioCodec(mp4 ? ["aac", "opus"] : ["opus"], sound));
  if (voice && !spoken) throw new FilmError("sound");

  const canvas = Object.assign(document.createElement("canvas"), frame);
  const pen = canvas.getContext("2d", { alpha: false })!;
  pen.imageSmoothingQuality = "high";
  const output = new m.Output({ format: mp4 ? new m.Mp4OutputFormat({ fastStart: "in-memory" }) : new m.WebMOutputFormat(), target: new m.BufferTarget() });
  const film = new m.CanvasSource(canvas, { codec: picture, quality, keyFrameInterval: 2 });
  output.addVideoTrack(film, { frameRate: RATE });
  const track = spoken ? new m.AudioBufferSource({ codec: spoken, quality: sound.quality }) : undefined;
  if (track) output.addAudioTrack(track);
  output.setMetadataTags({ title, ...(comment ? { comment, description: comment } : {}) });

  const open = new Map<number, Promise<{ at(t: number): Promise<Seen | undefined>; close(): void }>>();
  const scene = (i: number) => {
    const s = sources[i]!;
    if (!open.has(i)) open.set(i, isClip(s) ? openClip(s, frame) : openPicture(s, frame).then((p) => ({ at: async () => p, close: () => (p.image as ImageBitmap).close() })));
    return open.get(i)!;
  };
  const shut = async (i: number) => {
    const s = open.get(i);
    open.delete(i);
    await s?.then((x) => x.close(), () => {});
  };
  try {
    await output.start();
    if (track) {
      await track.add(voice!);
      track.close();
    }
    const frames = Math.round(line.total * RATE);
    for (let n = 0; n < frames; n++) {
      signal.throwIfAborted();
      const t = n / RATE;
      const at = sceneAt(line, t);
      if (at > 1) await shut(at - 2);
      if (at + 1 < sources.length) scene(at + 1).catch(() => {});
      const seen = new Map<number, Seen | undefined>();
      for (const i of [at - 1, at]) if (i >= 0 && i < sources.length && (i === at || t - line.scenes[at]!.from < FADE)) seen.set(i, await (await scene(i)).at(t - line.scenes[i]!.from));
      draw(pen, reel, t, (i) => seen.get(i));
      await film.add(t, 1 / RATE);
      if (n % 6 === 0) {
        onPart(n / frames);
        // The rest of the page gets a moment too, or the way out would not answer.
        await new Promise((go) => setTimeout(go));
      }
    }
    await output.finalize();
    return new Blob([output.target.buffer!], { type: mp4 ? "video/mp4" : "video/webm" });
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    for (const i of [...open.keys()]) await shut(i);
  }
}
