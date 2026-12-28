"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cuesOf, FORMATS, LONGEST_FILM, PACE, paceFor, saysTooLittle, startAt, suggestShots, timelineOf, versionInUse, type ClipNote, type Cue, type FilmFile, type Move, type Picture } from "@ljuset/domain";
import { checkText, describe, groundOf } from "@ljuset/domain/texts";
import { texts } from "@ljuset/i18n";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { Icon } from "@/components/Icon";
import { filmSrc, srcOf } from "@/lib/src";
import { useStudio, useStudioWords } from "../context";
import { previewed } from "../previewed";
import { Thumb } from "../Thumb";
import { useDraft } from "../useDraft";
import { useRecording } from "../useRecording";
import studio from "../Studio.module.css";
import { Choice, Order, Slider } from "./controls";
import { Pick } from "./Director";
import director from "./Director.module.css";
import type { Reel } from "./film/draw";
import { FilmError, makeFilm, openVoice, type Source } from "./film/make";
import { Screen, time, type Player } from "./film/Screen";
import { SaveBar } from "./SaveBar";
import css from "./Films.module.css";

interface ClipScene {
  file: File;
  /** How long the whole clip is. */
  whole: number;
  from: number;
  to: number;
  note: ClipNote;
}
type FilmScene = { id: string; move: Move; media?: string; clip?: ClipScene };
interface FilmWork {
  scenes: FilmScene[];
  seconds: number;
  format: "tall" | "wide";
  names: boolean;
  script: string;
  voice?: { buffer: AudioBuffer; seconds: number };
  cues: Cue[];
  drawn: boolean;
}
type Part = "pictures" | "voice" | "make";
const PARTS: Part[] = ["pictures", "voice", "make"];
/** Recordings and clips are only here in the browser, so they stay while Adam looks at something else in the Studio. */
const atWork = new Map<string, FilmWork>();
/** Spoken Swedish at an easy pace, in letters a second. */
const SPEECH = 14.5;

/** A film of the home, tall or wide, of pictures and clips, with Adam's voice if he likes. It is made here in the browser. */
export function Films({ id }: { id: string }) {
  const { library, href, gateway, keepFilm } = useStudio();
  const { locale, t, format: say } = useStudioWords();
  const { film: w } = workshopTexts(locale);
  const work = useDraft(id);
  const { record, draft, onEdit } = work;
  const { edit } = draft;
  const [part, setPart] = useState<Part>("pictures");
  const player = useRef<Player>(null);
  const [recording, setRecording] = useState(false);

  const media = useMemo(() => [...(record?.stored.listing.media ?? []), ...(edit.pictures ?? [])].filter((m) => m.kind === "photo" && library.media[m.id]).map((m) => m.id), [record, edit.pictures, library.media]);
  // The film is in Swedish, whatever language the Studio is in.
  const portal = useMemo(() => previewed(library, id, { ...draft, edit: { ...edit, direction: { ...edit.direction, shots: media.slice(0, 60).map((m) => ({ media: m, move: "still" as const })) } } }, "sv"), [library, id, draft, edit, media]);
  const home = portal.homes[0];
  const pictures = useMemo(() => new Map<string, Picture>(home ? [home.hero, ...home.walk.flatMap((r) => r.pictures), ...home.surroundings, ...(home.shots ?? []).map((s) => s.picture)].map((p) => [p.id, p]) : []), [home]);

  const [film, setFilm] = useState<FilmWork>(
    () =>
      atWork.get(id) ?? {
        scenes: (edit.direction?.shots ?? suggestShots({ hero: edit.hero ?? media[0], rooms: (edit.rooms ?? []).map((r) => r.media), surroundings: edit.surroundings ?? [] }, (m) => library.media[m])).filter((s) => media.includes(s.media)).map((s) => ({ id: s.media, ...s })),
        seconds: edit.direction?.seconds ?? 4,
        format: "tall",
        names: true,
        script: "",
        cues: [],
        drawn: false,
      },
  );
  const change = (next: Partial<FilmWork>) =>
    setFilm((f) => {
      const all = { ...f, ...next };
      atWork.set(id, all);
      return all;
    });
  const atRisk = !!film.voice || film.scenes.some((s) => s.clip);
  useEffect(() => {
    if (!atRisk) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [atRisk]);

  const name = (m: string) => edit.alt?.[m] ?? pictures.get(m)?.caption ?? w.clip;
  const shownAs = (m: string) => versionInUse(library, edit.versions, m)?.id ?? m;
  const { reel, sources } = useMemo(() => {
    const words = texts("sv").say.home.walk;
    const labelled = (what: string | undefined, ai: boolean | undefined) => what?.trim() && `${ai ? words.alteredByAi : words.altered}: ${what}`;
    const scenes = film.scenes.filter((s) => s.clip || pictures.has(s.media!));
    const room = (m?: string) => edit.rooms?.find((r) => m && r.media.includes(m))?.label;
    const line = timelineOf(scenes.map((s) => (s.clip ? s.clip.to - s.clip.from : film.seconds)), film.voice?.seconds);
    const agent = portal.agent;
    const made: Reel = {
      frame: FORMATS[film.format],
      scenes: scenes.map((s) => (s.clip ? { id: s.id, move: "still", label: labelled(s.clip.note.altered?.sv, s.clip.note.altered?.ai) } : { id: s.id, move: s.move, label: labelled(pictures.get(s.media!)!.altered?.what, pictures.get(s.media!)!.altered?.ai), room: room(s.media) })),
      line,
      address: home?.address ?? "",
      place: [...new Set([home?.area, home?.city ?? home?.municipality])].filter(Boolean).join(", "),
      closing: [agent?.name, agent?.office && `Mäklarringen ${agent.office}`, agent?.phone].filter((x): x is string => !!x),
      names: film.names,
      ...(film.voice && film.drawn ? { cues: film.cues } : {}),
    };
    const from: Source[] = scenes.map((s) => {
      if (s.clip) return { file: s.clip.file, from: s.clip.from, to: s.clip.to };
      const p = pictures.get(s.media!)!;
      return { src: srcOf(p, 4000), foot: (p.mark?.[1] ?? 0) / 100 };
    });
    return { reel: made, sources: from };
  }, [film, pictures, edit.rooms, portal.agent, home]);
  if (!record) return null;

  const clips = film.scenes.filter((s) => s.clip);
  const stills = film.scenes.length - clips.length;
  return (
    <>
      <p className={studio.up}>
        <a href={href(`hem-${id}`)} className="quiet">
          {w.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{w.title}</h1>
      <p className="soft">{record.stored.listing.address}</p>
      {!home ? (
        <p>{t.homes.noPicture}</p>
      ) : (
        <div className={css.room} data-format={film.format}>
          <div className={css.stage}>
            <Screen ref={player} reel={reel} sources={sources} voice={film.voice?.buffer} silent={recording} />
          </div>
          <div className={director.side}>
            <div className={director.tools} role="group" aria-label={w.title}>
              {PARTS.map((p) => (
                <button key={p} type="button" aria-pressed={p === part} disabled={recording} onClick={() => setPart(p)}>
                  {w.parts[p]}
                </button>
              ))}
            </div>
            {part === "pictures" && (
              <div className={director.panel}>
                <Choice name={w.format} options={(["tall", "wide"] as const).map((f) => [f, w.formats[f]] as const)} value={film.format} onChange={(format) => change({ format })} />
                <p className="soft">{w.formatHint[film.format]}</p>
                <Scenes film={film} onChange={change} media={media.filter((m) => pictures.has(m))} name={name} shownAs={shownAs} onShow={(i) => player.current?.show((reel.line.scenes[i]?.from ?? 0) + 1)} />
                <p>{film.scenes.length ? w.length(stills, clips.length, time(reel.line.total)) : w.none}</p>
              </div>
            )}
            {part === "voice" && <VoicePart id={id} film={film} onChange={change} stills={stills} clips={clips.reduce((n, s) => n + s.clip!.to - s.clip!.from, 0)} player={player} onRecording={setRecording} />}
            {part === "make" && <Make film={film} onChange={change} reel={reel} sources={sources} dirty={work.dirty} title={`${reel.address}, ${reel.place}`} keep={(blob) => keepFilm({ listingId: id, format: film.format, seconds: reel.line.total, cues: film.voice ? film.cues : [], spoken: !!film.voice, ...(reel.cues ? { drawn: true } : {}), pictures: [...new Set(film.scenes.flatMap((s) => (s.media ? [shownAs(s.media)] : [])))], clips: clips.map((s) => s.clip!.note) }, blob)} most={gateway.mostFilm} percent={(n) => say.percent(n)} />}
          </div>
        </div>
      )}
      <Finished id={id} films={Object.values(library.films).filter((f) => f.listingId === id).sort((a, b) => b.at.localeCompare(a.at))} inUse={edit.films ?? {}} onUse={(films) => onEdit({ ...edit, films: Object.keys(films).length ? films : undefined })} tooLittle={(f) => saysTooLittle(library, edit, f)} />
      <SaveBar work={work} id={id} />
    </>
  );
}

function Scenes({ film, onChange, media, name, shownAs, onShow }: { film: FilmWork; onChange(f: Partial<FilmWork>): void; media: string[]; name(m: string): string; shownAs(m: string): string; onShow(i: number): void }) {
  const { locale } = useStudioWords();
  const { film: w, director: d } = workshopTexts(locale);
  const [adding, setAdding] = useState(false);
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { scenes } = film;
  const put = (next: FilmScene[]) => onChange({ scenes: next });
  const called = (s: FilmScene) => (s.media ? name(s.media) : s.clip!.file.name);
  const addClip = async (file: File) => {
    const video = Object.assign(document.createElement("video"), { preload: "metadata", muted: true, src: URL.createObjectURL(file) });
    const whole = await new Promise<number>((done) => {
      video.onloadedmetadata = () => done(video.videoWidth ? video.duration : 0);
      video.onerror = () => done(0);
    });
    URL.revokeObjectURL(video.src);
    if (!whole || !Number.isFinite(whole)) return setBad(true);
    setBad(false);
    const end = Math.round(whole * 10) / 10;
    put([...scenes, { id: crypto.randomUUID(), move: "still", clip: { file, whole: end, from: 0, to: Math.min(end, 8), note: {} } }]);
  };
  return (
    <>
      <Slider name={w.pace} value={film.seconds} min={PACE.fastest} max={PACE.slowest} step={0.5} unit=" s" onChange={(seconds) => onChange({ seconds })} />
      <Order
        items={scenes}
        name={called}
        words={d.order}
        onChange={put}
        extra={(s) => (
          <button type="button" aria-label={d.film.remove(called(s))} onClick={() => put(scenes.filter((x) => x !== s))}>
            <Icon name="close" />
          </button>
        )}
      >
        {(s, i) =>
          s.clip ? (
            <Clip clip={s.clip} onChange={(clip) => put(scenes.map((x) => (x.id === s.id ? { ...x, clip } : x)))} onShow={() => onShow(i)} />
          ) : (
            <div className={director.shot}>
              <button type="button" className={css.thumb} aria-label={called(s)} onClick={() => onShow(i)}>
                <Thumb id={shownAs(s.media!)} sizes="5rem" />
              </button>
              <select aria-label={d.film.moveOf(called(s))} value={s.move} onChange={(e) => put(scenes.map((x) => (x.id === s.id ? { ...x, move: e.target.value as Move } : x)))}>
                {(Object.keys(d.moves) as Move[]).map((m) => (
                  <option key={m} value={m}>
                    {d.moves[m]}
                  </option>
                ))}
              </select>
            </div>
          )
        }
      </Order>
      <p className={studio.choices}>
        <button type="button" className={studio.second} aria-expanded={adding} onClick={() => setAdding(!adding)}>
          {adding ? w.addDone : w.add}
        </button>
        <button type="button" className={studio.second} onClick={() => input.current!.click()}>
          {w.addClip}
        </button>
        <input ref={input} type="file" accept="video/*" hidden aria-label={w.addClip} onChange={(e) => (e.target.files?.[0] && void addClip(e.target.files[0]), (e.target.value = ""))} />
      </p>
      {bad && (
        <p className={studio.error} role="alert">
          {w.clipBad}
        </p>
      )}
      {scenes.some((s) => s.clip) && <p className="soft">{w.clipHint}</p>}
      {adding && <Pick media={media} chosen={scenes.flatMap((s) => s.media ?? [])} name={name} shownAs={shownAs} onPick={(m) => put(scenes.some((s) => s.media === m) ? scenes.filter((s) => s.media !== m) : [...scenes, { id: m, media: m, move: scenes.length % 2 ? "left" : "right" }])} />}
    </>
  );
}

/** What has to be told about a clip before it can be in a film. */
const complete = ({ note: n }: ClipScene) => (!n.air || !!n.air.permit.trim()) && (!n.altered || (!!n.altered.sv.trim() && !!n.altered.en.trim()));

function Clip({ clip, onChange, onShow }: { clip: ClipScene; onChange(c: ClipScene): void; onShow(): void }) {
  const { locale } = useStudioWords();
  const { film: w } = workshopTexts(locale);
  const id = useId();
  const { note } = clip;
  const tell = (next: ClipNote) => onChange({ ...clip, note: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as ClipNote });
  const field = (key: string, label: string, value: string, set: (v: string) => void, hint?: string) => (
    <div className={studio.field}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} value={value} maxLength={key === "permit" ? 80 : 300} aria-describedby={hint && `${id}-${key}-hint`} onChange={(e) => set(e.target.value)} />
      {hint && (
        <p id={`${id}-${key}-hint`} className="soft">
          {hint}
        </p>
      )}
    </div>
  );
  return (
    <div className={css.clip} data-wide>
      <button type="button" className={css.clipName} onClick={onShow}>
        <strong>{w.clip}</strong> <span className="soft">{clip.file.name}</span>
      </button>
      <Slider name={w.from} value={clip.from} min={0} max={clip.whole} step={0.1} unit=" s" onChange={(v) => (onChange({ ...clip, from: Math.min(v, clip.to - 1) < 0 ? 0 : Math.min(v, clip.to - 1) }), onShow())} />
      <Slider name={w.to} value={clip.to} min={0} max={clip.whole} step={0.1} unit=" s" onChange={(v) => onChange({ ...clip, to: Math.min(clip.whole, Math.max(v, clip.from + 1)) })} />
      <label className={studio.check}>
        <input type="checkbox" checked={!!note.air} onChange={(e) => tell({ ...note, air: e.target.checked ? { permit: "" } : undefined })} />
        {w.air}
      </label>
      {note.air && field("permit", w.permit, note.air.permit, (permit) => tell({ ...note, air: { permit } }), w.permitHint)}
      <label className={studio.check}>
        <input type="checkbox" checked={!!note.altered} onChange={(e) => tell({ ...note, altered: e.target.checked ? { sv: "", en: "", ai: false } : undefined })} />
        {w.changed}
      </label>
      {note.altered && (
        <>
          {field("what", w.what, note.altered.sv, (sv) => tell({ ...note, altered: { ...note.altered!, sv } }))}
          {field("what-en", w.whatEn, note.altered.en, (en) => tell({ ...note, altered: { ...note.altered!, en } }))}
          <label className={studio.check}>
            <input type="checkbox" checked={note.altered.ai} onChange={(e) => tell({ ...note, altered: { ...note.altered!, ai: e.target.checked } })} />
            {w.byAi}
          </label>
        </>
      )}
    </div>
  );
}

function VoicePart({ id, film, onChange, stills, clips, player, onRecording }: { id: string; film: FilmWork; onChange(f: Partial<FilmWork>): void; stills: number; clips: number; player: React.RefObject<Player | null>; onRecording(on: boolean): void }) {
  const { library, href } = useStudio();
  const { locale, format } = useStudioWords();
  const { film: words, texts: tw } = workshopTexts(locale);
  const w = words.voice;
  const field = useId();
  const record = useDraft(id);
  const recorder = useRecording(LONGEST_FILM - 10, 128_000);
  const [broken, setBroken] = useState(false);
  const [english, setEnglish] = useState(film.cues.some((c) => c.en));
  const { voice, cues, script } = film;
  const on = recorder.seconds !== undefined;

  // What has been recorded is made ready at once, and what was written becomes the captions.
  const taken = useRef(recorder.take);
  useEffect(() => {
    const { take } = recorder;
    if (!take || taken.current === take) return;
    taken.current = take;
    player.current?.pause();
    onRecording(false);
    openVoice(take.blob).then(
      (buffer) => {
        const seconds = Math.round(buffer.duration * 10) / 10;
        setBroken(false);
        onChange({ voice: { buffer, seconds }, cues: cuesOf(script, seconds) });
        player.current?.show(0);
      },
      () => setBroken(true),
    );
  });
  const write = (next: string) => onChange({ script: next, ...(voice ? { cues: cuesOf(next, voice.seconds) } : {}) });
  const ground = useMemo(() => record.record && groundOf(library, record.record, record.draft.edit, {}, new Date().getFullYear()), [library, record.record, record.draft.edit]);
  const doubtful = useMemo(() => (ground ? checkText(script, ground, record.draft.edit.vouched).filter((c) => c.state === "open" || c.state === "against") : []), [script, ground, record.draft.edit.vouched]);
  const count = script.trim() ? script.trim().split(/\s+/).length : 0;
  const fit = voice && paceFor(voice.seconds, stills, clips);
  return (
    <div className={director.panel}>
      <div className={studio.field}>
        <label htmlFor={field}>{w.script}</label>
        <textarea id={field} lang="sv" rows={7} value={script} maxLength={3000} readOnly={on} data-reading={on || undefined} className={css.script} aria-describedby={`${field}-hint`} onChange={(e) => write(e.target.value)} />
        <p id={`${field}-hint`} className="soft">
          {count ? w.words(count, time(script.length / SPEECH)) : w.scriptHint}
        </p>
      </div>
      {!count && ground && (
        <button type="button" className={studio.small} onClick={() => write(describe(ground, () => undefined).slice(0, 3).map((p) => p.map((l) => l.sv).join(" ")).join("\n"))}>
          {w.draft}
        </button>
      )}
      {doubtful.length > 0 && !on && (
        <details className={css.doubt}>
          <summary>{words.check(doubtful.length)}</summary>
          <ul>
            {doubtful.map((c) => (
              <li key={c.at[0]}>
                {tw.check.quote(c.sentence)}{" "}
                <span className="soft">{[...new Set(c.claims.filter((x) => x.state !== "supported").map((x) => tw.why[x.why!]))].join(" ")}</span>
              </li>
            ))}
          </ul>
          <a href={href(`text-${id}`)} className="quiet">
            {tw.title}
          </a>
        </details>
      )}
      <div className={css.record}>
        {on ? (
          <>
            <p role="status">
              <i aria-hidden="true" /> {w.recording(time(recorder.seconds!))}
            </p>
            <button type="button" className={studio.second} onClick={recorder.stop}>
              {w.stop}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={studio.second}
              onClick={async () => {
                onRecording(true);
                if (await recorder.start()) player.current?.play(0);
                else onRecording(false);
              }}
            >
              <Icon name="speak" />
              {voice ? w.again : w.record}
            </button>
            {voice ? (
              <button type="button" className={studio.small} onClick={() => (recorder.drop(), onChange({ voice: undefined, cues: [], drawn: false }))}>
                {w.drop}
              </button>
            ) : (
              <span className="soft">{w.hint}</span>
            )}
          </>
        )}
      </div>
      {(recorder.problem || broken) && (
        <p className={studio.error} role="alert">
          {recorder.problem ? w[recorder.problem] : w.broken}
        </p>
      )}
      {voice && !on && (
        <>
          <p>{w.have(time(voice.seconds))}</p>
          {stills > 0 && fit !== film.seconds && (
            <button type="button" className={studio.second} onClick={() => onChange({ seconds: fit })}>
              {w.fit(`${format.decimal(fit!)} s`)}
            </button>
          )}
          <h2>{w.captions}</h2>
          <p className={cues.length ? "soft" : studio.error}>{cues.length ? w.captionsHint : w.need}</p>
          {cues.length > 0 && (
            <>
              <ol className={css.cues}>
                {cues.map((c, i) => (
                  <li key={i}>
                    <input type="number" inputMode="decimal" step={0.1} min={0} max={voice.seconds} value={c.from} disabled={i === 0} aria-label={w.starts(i + 1)} onChange={(e) => e.target.value && onChange({ cues: startAt(cues, i, Number(e.target.value)) })} />
                    <p lang="sv">{c.text}</p>
                    {i > 0 && (
                      <button type="button" className={studio.small} aria-label={w.hereOf(i + 1)} onClick={() => onChange({ cues: startAt(cues, i, player.current?.now() ?? c.from) })}>
                        {w.here}
                      </button>
                    )}
                    {english && <input lang="en" value={c.en ?? ""} maxLength={300} aria-label={w.en(i + 1)} placeholder={tw.english.title} onChange={(e) => onChange({ cues: cues.map((x, n) => (n === i ? { from: x.from, to: x.to, text: x.text, ...(e.target.value ? { en: e.target.value } : {}) } : x)) })} />}
                  </li>
                ))}
              </ol>
              {!english && (
                <button type="button" className={studio.small} onClick={() => setEnglish(true)}>
                  {w.enShow}
                </button>
              )}
              <label className={studio.check}>
                <input type="checkbox" checked={film.drawn} onChange={(e) => onChange({ drawn: e.target.checked })} />
                <span>
                  {w.drawn}
                  <span className={`soft ${css.under}`}>{w.drawnHint}</span>
                </span>
              </label>
            </>
          )}
        </>
      )}
    </div>
  );
}

type Problem = keyof ReturnType<typeof workshopTexts>["film"]["problems"];
function Make({ film, onChange, reel, sources, dirty, title, keep, most, percent }: { film: FilmWork; onChange(f: Partial<FilmWork>): void; reel: Reel; sources: Source[]; dirty: boolean; title: string; keep(blob: Blob): Promise<string | undefined>; most: number; percent(n: number): string }) {
  const { locale } = useStudioWords();
  const { film: w } = workshopTexts(locale);
  const [part, setPart] = useState<number | "keeping">();
  const [problem, setProblem] = useState<Problem>();
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState<{ url: string; name: string }>();
  const abort = useRef<AbortController>(undefined);
  useEffect(() => () => abort.current?.abort(), []);
  const lacks = !film.scenes.length
    ? w.none
    : reel.line.total > LONGEST_FILM
      ? w.long
      : film.scenes.some((s) => s.clip && !complete(s.clip))
        ? w.lacks
        : film.voice && !film.cues.length
          ? w.voice.need
          : dirty
            ? w.saveFirst
            : undefined;
  const make = async () => {
    const stop = (abort.current = new AbortController());
    setProblem(undefined);
    setDone(false);
    setLeft(undefined);
    setPart(0);
    // A phone that goes dark stops the work.
    const awake = await navigator.wakeLock?.request("screen").catch(() => undefined);
    try {
      const labels = [...new Set(reel.scenes.flatMap((s) => s.label ?? []))];
      const blob = await makeFilm({ reel, sources, voice: film.voice?.buffer, title, comment: labels.join(". ") || undefined, most, signal: stop.signal, onPart: setPart });
      setPart("keeping");
      if (await keep(blob)) setDone(true);
      else {
        setProblem("kept");
        setLeft({ url: URL.createObjectURL(blob), name: fileName(reel.address, film.format, blob.type) });
      }
    } catch (e) {
      if (!stop.signal.aborted) {
        if (!(e instanceof FilmError)) console.error(e);
        setProblem(e instanceof FilmError ? e.why : "other");
      }
    } finally {
      setPart(undefined);
      void awake?.release();
    }
  };
  return (
    <div className={director.panel}>
      <Choice name={w.format} options={(["tall", "wide"] as const).map((f) => [f, w.formats[f]] as const)} value={film.format} onChange={(format) => onChange({ format })} disabled={part !== undefined} />
      <label className={studio.check}>
        <input type="checkbox" checked={film.names} disabled={part !== undefined} onChange={(e) => onChange({ names: e.target.checked })} />
        {w.names}
      </label>
      {part === undefined ? (
        <button type="button" className="action" disabled={!!lacks} onClick={() => void make()}>
          {w.make[film.format]}
        </button>
      ) : (
        <div className={css.making}>
          <progress max={1} value={part === "keeping" ? undefined : part} aria-label={w.parts.make} />
          <p>{part === "keeping" ? w.keeping : w.making(percent(part))}</p>
          <p className="soft">{w.stay}</p>
          {part !== "keeping" && (
            <button type="button" className={studio.small} onClick={() => abort.current?.abort()}>
              {w.stop}
            </button>
          )}
        </div>
      )}
      {lacks && part === undefined && <p className="soft">{lacks}</p>}
      <p role="status">{done ? w.made : ""}</p>
      {problem && (
        <p className={studio.error} role="alert">
          {w.problems[problem]}
        </p>
      )}
      {left && (
        <a href={left.url} download={left.name} className={studio.second}>
          {w.download}
        </a>
      )}
    </div>
  );
}
const fileName = (address: string, format: "tall" | "wide", type: string) =>
  `${address.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${format === "tall" ? "staende" : "liggande"}.${type === "video/webm" ? "webm" : "mp4"}`;

function Finished({ id, films, inUse, onUse, tooLittle }: { id: string; films: FilmFile[]; inUse: { tall?: string; wide?: string }; onUse(films: { tall?: string; wide?: string }): void; tooLittle(f: FilmFile): boolean }) {
  const { library } = useStudio();
  const { locale, moment } = useStudioWords();
  const { film: w } = workshopTexts(locale);
  const address = library.stores.flatMap((s) => s.listings).find((s) => s.listing.id === id)?.listing.address ?? "";
  return (
    <section className={css.finished}>
      <h2>{w.films}</h2>
      {!films.length && <p className="soft">{w.noFilms}</p>}
      <ul>
        {films.map((f) => {
          const used = inUse[f.format] === f.id;
          const src = filmSrc(f.path);
          const { [f.format]: _u, ...others } = inUse;
          return (
            <li key={f.id} data-format={f.format}>
              <video src={src} controls playsInline preload="metadata" aria-label={w.about(w.formats[f.format], time(f.seconds), moment(f.at))} />
              <div>
                <p>{w.about(w.formats[f.format], time(f.seconds), moment(f.at))}</p>
                {used && <p className={studio.flag}>{w.onPage}</p>}
                {f.said.length > 0 && <p className="soft">{`${w.labels}: ${f.said.join("; ")}`}</p>}
                {tooLittle(f) && <p className={studio.error}>{w.outdated}</p>}
                <p className={css.acts}>
                  <button type="button" className={studio.small} onClick={() => onUse(used ? others : { ...inUse, [f.format]: f.id })}>
                    {used ? w.hide : w.show}
                  </button>
                  <a href={src} download={fileName(address, f.format, f.type)} className={studio.small}>
                    {w.download}
                  </a>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
