"use client";
import { useState } from "react";
import { AREA_KEYS, draftOf, hashCode, INTAKE_PARTS, KEY_DAYS, newCode, newId, picturesOfHome, type AreaKey, type IntakeDraft } from "@ljuset/domain";
import { Photo } from "@/components/Photo";
import { useStudio, useStudioWords } from "../context";
import { isoToDay } from "../people/Client";
import { Choice, Field, Share, Tick, WaitForYes } from "../people/common";
import { Recorder } from "../people/Recorder";
import { Pin, useIntakeState } from "./Intakes";
import { buyersFor, meetingAt, timeOf, unsaved, useOpenPortal } from "./shared";
import css from "../Studio.module.css";
import own from "./Mandates.module.css";

const OUTCOMES = ["won", "lost"] as const;
/** What can be written as a number, and nothing when it cannot. */
const numberIn = (text: string, least: number, most: number) => {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() && n >= least && n <= most ? n : undefined;
};

/** One presentation: every part can be changed, and the key can be sent at any time. */
export function IntakeEditor({ id }: { id: string }) {
  const { circle, library, act, busy, href, may, gateway, intakePicture } = useStudio();
  const { t, p, m, say, format } = useStudioWords();
  const { portal, look } = useOpenPortal();
  const state = useIntakeState();
  const w = m.intake;
  const kept = circle.intakes.find((i) => i.id === id)!;
  const person = circle.people.find((x) => x.id === kept.personId)!;
  const [told, setTold] = useState<IntakeDraft>(() => unsaved.get(id) ?? draftOf(kept));
  const [dirty, setDirty] = useState(unsaved.has(id));
  const text = (n?: number) => (n === undefined ? "" : String(n).replace(".", ","));
  const [size, setSize] = useState({ rooms: text(told.rooms), livingArea: text(told.livingArea), floor: text(told.floor), builtYear: text(told.builtYear) });
  const [day, setDay] = useState(isoToDay(told.meeting));
  const [time, setTime] = useState(timeOf(told.meeting) || "17:00");
  const [made, setMade] = useState<{ code: string; until: string }>();
  const [adding, setAdding] = useState(false);
  const [wrong, setWrong] = useState(false);

  const change = (next: Partial<IntakeDraft>) => {
    const now = { ...told, ...next };
    // What is taken away should not be sent as something empty.
    for (const k of Object.keys(now) as (keyof IntakeDraft)[]) if (now[k] === undefined) delete now[k];
    unsaved.set(id, now);
    setTold(now);
    setDirty(true);
    setWrong(false);
  };
  const LIMITS = { rooms: [1, 30], livingArea: [1, 2000], floor: [-3, 60], builtYear: [1500, 2100] } as const;
  const sized = (key: keyof typeof LIMITS, value: string) => (setSize({ ...size, [key]: value }), change({ [key]: numberIn(value, LIMITS[key][0], LIMITS[key][1]) }));
  const meets = (d: string, at: string) => (setDay(d), setTime(at), change({ meeting: d ? meetingAt(d, at || "17:00") : undefined }));

  async function save(): Promise<boolean> {
    if (!told.address.trim()) {
      setWrong(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("main [aria-invalid=true]")?.focus());
      return false;
    }
    const tidy: IntakeDraft = { ...told, address: told.address.trim(), steps: told.steps.filter((s) => s.what.trim()).map((s) => ({ what: s.what.trim(), ...(s.when?.trim() ? { when: s.when.trim() } : {}) })) };
    if (!tidy.greeting?.trim()) delete tidy.greeting;
    if (!(await act({ do: "intake", intake: tidy }))) return false;
    unsaved.delete(id);
    setTold(tidy);
    setDirty(false);
    return true;
  }
  async function send() {
    if (dirty && !(await save())) return;
    const code = newCode();
    if (await act({ do: "send-intake", id, key: { id: newId(), hash: await hashCode(code) } })) setMade({ code, until: new Date(Date.now() + KEY_DAYS * 86_400_000).toISOString() });
  }
  async function upload(file: File | undefined, use: (one: NonNullable<Awaited<ReturnType<typeof intakePicture>>>) => void) {
    if (!file) return;
    setAdding(true);
    const one = await intakePicture(person.id, file);
    if (one) use(one);
    setAdding(false);
  }
  const quotes = (library.profile?.quotes ?? []).filter((q) => q.consentAt);
  const buyers = buyersFor(circle, told);
  const homes = portal.homes;

  return (
    <>
      <p className={css.up}>
        <a href={href("intag")} className="quiet">
          {w.title}
        </a>
        <a href={href(`prov-${id}`)} className="quiet">
          {w.show}
        </a>
      </p>
      <div className={css.stackTight}>
        <h1 tabIndex={-1}>{kept.address}</h1>
        <p>
          <a href={href(`kund-${person.id}`)}>{w.to(person.name)}</a>
        </p>
        <p className="soft">{state(kept)}.</p>
      </div>

      <section className={own.send} aria-labelledby="skicka">
        <h2 id="skicka">{made ? w.ready(person.name) : kept.sentAt ? w.sendNew : w.send}</h2>
        {made ? (
          <Share person={person} {...made} />
        ) : (
          <>
            <p>{w.sendText}</p>
            <WaitForYes />
            <button type="button" className={kept.sentAt ? css.second : "action"} disabled={busy} onClick={() => void send()}>
              {kept.sentAt ? w.sendNew : w.send}
            </button>
          </>
        )}
      </section>

      {kept.sentAt && (
        <section className={own.send} aria-labelledby="utfall">
          <h2 id="utfall">{w.outcome}</h2>
          {kept.outcome ? (
            <>
              <p>{w.outcomes[kept.outcome]}.</p>
              {kept.outcome === "won" && <p>{w.wonNext}</p>}
              <p className={css.choices}>
                {kept.outcome === "won" && may("homes") && (
                  <a href={href("ny")} className={css.second}>
                    {w.wonGo}
                  </a>
                )}
                <button type="button" className={css.small} disabled={busy} onClick={() => void act({ do: "intake-outcome", id })}>
                  {w.outcomeUndo}
                </button>
              </p>
            </>
          ) : (
            <p className={css.choices}>
              {OUTCOMES.map((o) => (
                <button key={o} type="button" className={css.second} disabled={busy} onClick={() => void act({ do: "intake-outcome", id, outcome: o })}>
                  {w.outcomes[o]}
                </button>
              ))}
            </p>
          )}
        </section>
      )}

      <form
        className={css.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <details className={css.section} open>
          <summary>
            <h2>{w.greeting}</h2>
          </summary>
          <div className={css.sheetForm}>
            <Field label={w.greeting} rows={5} value={told.greeting ?? ""} hint={w.greetingHint} onChange={(greeting) => change({ greeting })} />
            <div className={css.stackTight}>
              <h3>{w.voice}</h3>
              <Recorder client={person.id} voice={told.voice} onChange={(voice) => change({ voice })} />
            </div>
            <div className={css.stackTight}>
              <h3>{w.meeting}</h3>
              <p className="soft">{w.meetingText}</p>
              <div className={own.when}>
                <Field label={w.meetingDay} type="date" value={day} onChange={(d) => meets(d, time)} />
                <Field label={w.meetingTime} type="time" value={time} onChange={(at) => meets(day, at)} />
              </div>
            </div>
          </div>
        </details>

        <details className={css.section} open>
          <summary>
            <h2>{w.home}</h2>
          </summary>
          <div className={css.facts}>
            <Field label={w.address} value={told.address} max={160} error={wrong ? w.wrong.address : undefined} onChange={(address) => change({ address })} />
            <Choice label={w.area} value={told.area ?? ""} options={[["", w.areaOther], ...AREA_KEYS.map((k) => [k, say.agentPage.areaNames[k]] as const)]} onChange={(area) => change({ area: (area || undefined) as AreaKey | undefined })} />
            {(["rooms", "livingArea", "floor", "builtYear"] as const).map((k) => (
              <Field key={k} label={w[k]} value={size[k]} max={6} onChange={(v) => sized(k, v)} />
            ))}
            {(["elevator", "outdoor"] as const).map((k) => (
              <Choice key={k} label={w[k]} value={told[k] === undefined ? "0" : told[k] ? "1" : "2"} options={w.yesNo.map((name, i) => [String(i), name] as const)} onChange={(v) => change({ [k]: v === "0" ? undefined : v === "1" })} />
            ))}
          </div>
          <Pin at={told.position} label={told.address} onChange={(position) => change({ position })} />
          <div className={css.stackTight}>
            <h3>{w.plan}</h3>
            {told.plan && <img src={gateway.file(told.plan.file)} width={told.plan.width} height={told.plan.height} alt="" className={own.plan} />}
            <p className={css.choices}>
              <Upload label={w.planAdd} busy={adding} onFile={(f) => void upload(f, (plan) => change({ plan }))} />
              {told.plan && (
                <button type="button" className={css.small} onClick={() => change({ plan: undefined })}>
                  {w.planRemove}
                </button>
              )}
            </p>
          </div>
        </details>

        <details className={css.section} open>
          <summary>
            <h2>{w.ideas}</h2>
            <span className="soft">{w.ideasText}</span>
          </summary>
          {told.ideas.length > 0 && (
            <ul className={css.roomHomes}>
              {told.ideas.map((idea, n) => {
                const shown = idea.from && (look(idea.from.home, idea.from.picture) ?? kept.ideas.find((i) => i.shown?.picture.id === idea.from!.picture)?.shown);
                const put = (next: Partial<typeof idea>) => change({ ideas: told.ideas.map((x) => (x === idea ? { ...x, ...next } : x)) });
                return (
                  <li key={idea.id}>
                    {shown ? <Photo picture={shown.picture} sizes="12rem" className={own.idea} /> : idea.own && <img src={gateway.file(idea.own.file)} width={idea.own.width} height={idea.own.height} alt="" className={own.idea} />}
                    <div>
                      <Field label={w.ideaWords} rows={2} max={1000} value={idea.words} onChange={(words) => put({ words })} />
                      <button type="button" className={css.small} onClick={() => change({ ideas: told.ideas.filter((x) => x !== idea) })}>
                        {w.ideaRemove}
                        <span className="sr"> {n + 1}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {told.ideas.length < 20 && (
            <div className={css.stackTight}>
              <Upload label={w.ideaOwn} busy={adding} onFile={(f) => void upload(f, (picture) => change({ ideas: [...told.ideas, { id: newId(), words: "", own: picture }] }))} />
              {homes.length > 0 && <Picker homes={homes} taken={told.ideas.flatMap((i) => i.from?.picture ?? [])} onPick={(home, picture) => change({ ideas: [...told.ideas, { id: newId(), words: "", from: { home, picture } }] })} />}
            </div>
          )}
        </details>

        <details className={css.section}>
          <summary>
            <h2>{w.steps}</h2>
            <span className="soft">{format.number(told.steps.length)}</span>
          </summary>
          <ol className={css.lines}>
            {told.steps.map((s, n) => {
              const put = (next: Partial<typeof s>) => change({ steps: told.steps.map((x, i) => (i === n ? { ...x, ...next } : x)) });
              return (
                <li key={n} className={own.step}>
                  <Field label={w.stepWhat(n + 1)} value={s.what} max={300} onChange={(what) => put({ what })} />
                  <Field label={w.stepWhen} value={s.when ?? ""} max={120} onChange={(when) => put({ when })} />
                  <button type="button" className={css.small} onClick={() => change({ steps: told.steps.filter((_, i) => i !== n) })}>
                    {t.remove}
                    <span className="sr">: {w.stepRemove(n + 1)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {told.steps.length < 20 && (
            <button type="button" className={css.second} onClick={() => change({ steps: [...told.steps, { what: "" }] })}>
              {w.stepAdd}
            </button>
          )}
        </details>

        <details className={css.section}>
          <summary>
            <h2>{w.parts}</h2>
          </summary>
          <div className={css.sheetForm}>
            <fieldset className={css.options}>
              <legend className="sr">{w.parts}</legend>
              {INTAKE_PARTS.map((part) => (
                <Tick key={part} label={w.partNames[part]} on={!told.without.includes(part)} onChange={(on) => change({ without: on ? told.without.filter((x) => x !== part) : [...told.without, part] })} />
              ))}
            </fieldset>
            {!told.without.includes("buyers") && (
              <div className={css.stackTight}>
                <h3>{w.partNames.buyers}</h3>
                <p>{w.buyers(buyers)}.</p>
                <p className="soft">{buyers ? w.buyersNote : w.buyersZero}</p>
              </div>
            )}
            {!told.without.includes("reviews") && (
              <div className={css.stackTight}>
                <h3>{w.reviews}</h3>
                <p className="soft">{quotes.length ? w.reviewsText : w.reviewsNone}</p>
                {quotes.map((q) => (
                  <Tick key={q.id} label={q.text} small={q.author} on={told.quotes.includes(q.id)} onChange={(on) => change({ quotes: on ? [...told.quotes, q.id].slice(0, 12) : told.quotes.filter((x) => x !== q.id) })} />
                ))}
                {may("homes") && (
                  <a href={href("profil")} className="quiet">
                    {w.reviewsGo}
                  </a>
                )}
              </div>
            )}
            {homes.length > 0 && (
              <div className={css.stackTight}>
                <Choice label={w.example} value={homes.some((h) => h.id === told.example) ? told.example! : ""} options={[["", w.exampleNone], ...homes.map((h) => [h.id, h.address] as const)]} onChange={(example) => change({ example: example || undefined })} />
                <p className="soft">{w.exampleText}</p>
              </div>
            )}
          </div>
        </details>

        {dirty && (
          <div className={css.bar}>
            <p>{t.unsaved}</p>
            <button
              type="button"
              className={css.second}
              disabled={busy}
              onClick={() => {
                unsaved.delete(id);
                const back = draftOf(kept);
                setTold(back);
                setSize({ rooms: text(back.rooms), livingArea: text(back.livingArea), floor: text(back.floor), builtYear: text(back.builtYear) });
                setDay(isoToDay(back.meeting));
                setTime(timeOf(back.meeting) || "17:00");
                setDirty(false);
              }}
            >
              {t.undo}
            </button>
            <button type="submit" className="action" disabled={busy || adding}>
              {busy ? t.saving : t.save}
            </button>
          </div>
        )}
      </form>

      {kept.sentAt ? (
        <p className="soft">{w.removed}</p>
      ) : (
        <p>
          <button type="button" className={css.small} disabled={busy} onClick={() => void act({ do: "drop-intake", id }).then((ok) => ok && (unsaved.delete(id), (location.hash = href("intag"))))}>
            {w.remove}
          </button>
        </p>
      )}
    </>
  );
}

function Upload({ label, busy, onFile }: { label: string; busy: boolean; onFile: (file?: File) => void }) {
  return (
    <label className={css.chooser} data-disabled={busy || undefined}>
      {label}
      <input type="file" accept="image/*" disabled={busy} onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ""))} />
    </label>
  );
}

/** Pictures from the homes that are out, as they look on their pages with labels and all. */
function Picker({ homes, taken, onPick }: { homes: ReturnType<typeof useOpenPortal>["portal"]["homes"]; taken: string[]; onPick: (home: string, picture: string) => void }) {
  const { m } = useStudioWords();
  const w = m.intake;
  const [home, setHome] = useState("");
  const shown = homes.find((h) => h.id === home);
  return (
    <>
      <Choice label={w.ideaPick} value={home} options={[["", w.ideaHome], ...homes.map((h) => [h.id, h.address] as const)]} onChange={setHome} />
      {shown && (
        <ul className={own.picker}>
          {picturesOfHome(shown).map((x, n) => (
            <li key={x.id}>
              <button type="button" aria-label={w.ideaTake(shown.address, n + 1)} aria-pressed={taken.includes(x.id)} disabled={taken.includes(x.id)} onClick={() => onPick(shown.id, x.id)}>
                <Photo picture={x} sizes="10rem" alt="" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
