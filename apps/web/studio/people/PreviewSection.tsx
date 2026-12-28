"use client";
import { useState } from "react";
import { isOwner, lastConsent, newId, previewBlock, previewIsOn, records } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import { dayToIso, isoToDay } from "./Client";
import { Choice, Field, Tick } from "./common";
import css from "../Studio.module.css";

/** Showing a home to a few before everyone. Only for drafts, only by the rules, and only after the seller's written yes. */
export function PreviewSection({ id }: { id: string }) {
  const { circle, library, act, busy, href, me } = useStudio();
  const { p, format } = useStudioWords();
  const words = p.preview;
  const home = records(library).find((r) => r.stored.listing.id === id)?.home;
  const [now] = useState(() => new Date().toISOString());
  const [until, setUntil] = useState("");
  const [some, setSome] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [wrong, setWrong] = useState(false);
  if (!home || !isOwner(me)) return null;
  const block = previewBlock(circle, { id, hero: home.hero });
  const consent = lastConsent(circle, id);
  const running = circle.previews.find((x) => x.listingId === id && previewIsOn(x, now) && !x.stoppedAt);
  const last = circle.previews.filter((x) => x.listingId === id).at(-1);
  const days = circle.rules.preview?.days ?? 0;
  const most = isoToDay(new Date(Date.parse(now) + days * 86_400_000).toISOString());
  const members = circle.people.filter((x) => x.state === "active" && x.roles.includes("member"));
  const date = (iso: string) => format.date(new Date(iso));

  async function start() {
    // Noon on the last day, but never longer than agreed on, counted from this minute.
    const end = until && Math.min(Date.parse(dayToIso(until)) + 6 * 3_600_000, Date.now() + days * 86_400_000 - 60_000);
    if (!end || end <= Date.now() || until > most || (some && !chosen.length)) return setWrong(true);
    await act({ do: "preview", preview: { id: newId(), listingId: id, from: new Date().toISOString(), until: new Date(end).toISOString(), chosen: some ? chosen : [] } });
  }
  return (
    <details id="preview" className={css.section} open={!!running}>
      <summary>
        <h2>{words.title}</h2>
        <span className="soft">{running ? words.running(date(running.until)) : ""}</span>
      </summary>
      {block === "rules" ? (
        <>
          <p>{words.off}</p>
          <a href={href("regler")} className="quiet">
            {words.toRules}
          </a>
        </>
      ) : (
        <div className={css.sheetForm}>
          <h3>{words.answers}</h3>
          <p>{consent ? (consent.says === "yes" ? words.yes : words.no)(consent.name, date(consent.at)) : words.waiting}</p>
          <Paper id={id} />
          {block === "picture" && <p>{words.noPicture}</p>}
          {running ? (
            <button type="button" className={css.second} disabled={busy} onClick={() => act({ do: "stop-preview", id: running.id })}>
              {words.stop}
            </button>
          ) : (
            !block && (
              <>
                {last?.stoppedAt && <p className="soft">{words.ended(date(last.stoppedAt))}</p>}
                <Field label={words.until} type="date" value={until} min={isoToDay(now)} most={most} hint={words.untilHint(days)} error={wrong ? words.wrongDate : undefined} onChange={(v) => (setUntil(v), setWrong(false))} />
                <fieldset className={css.options}>
                  <legend>{words.who}</legend>
                  {[false, true].map((x) => (
                    <label key={String(x)}>
                      <input type="radio" name={`who-${id}`} checked={some === x} onChange={() => (setSome(x), setWrong(false))} />
                      <span>{x ? words.some : words.all}</span>
                    </label>
                  ))}
                </fieldset>
                {some && members.map((m) => <Tick key={m.id} label={m.name} on={chosen.includes(m.id)} onChange={(on) => (setChosen(on ? [...chosen, m.id] : chosen.filter((x) => x !== m.id)), setWrong(false))} />)}
                <button type="button" className="action" disabled={busy} onClick={start}>
                  {words.start}
                </button>
              </>
            )
          )}
        </div>
      )}
    </details>
  );
}

function Paper({ id }: { id: string }) {
  const { act, busy } = useStudio();
  const { p } = useStudioWords();
  const words = p.preview;
  const [open, setOpen] = useState(false);
  const [told, setTold] = useState({ name: "", on: "", says: "" });
  if (!open) {
    return (
      <button type="button" className={css.small} onClick={() => setOpen(true)}>
        {words.paper}
      </button>
    );
  }
  const ready = told.name.trim() && told.on && told.says;
  return (
    <div className={css.sheetForm}>
      <div className={css.facts}>
        <Field label={words.paperName} value={told.name} max={120} onChange={(name) => setTold({ ...told, name })} />
        <Field label={words.paperDate} type="date" most={isoToDay(new Date().toISOString())} value={told.on} onChange={(on) => setTold({ ...told, on })} />
        <Choice label={words.paperSays} value={told.says} options={[["", p.card.choose], ["yes", words.says.yes], ["no", words.says.no]]} onChange={(says) => setTold({ ...told, says })} />
      </div>
      <button
        type="button"
        className={css.second}
        disabled={busy || !ready}
        onClick={async () => {
          const ok = await act({ do: "consent", consent: { id: newId(), listingId: id, name: told.name.trim(), says: told.says as "yes" | "no", how: "paper", text: words.paperText, version: "paper", at: dayToIso(told.on) } });
          if (ok) setOpen(false);
        }}
      >
        {words.paperSave}
      </button>
    </div>
  );
}
