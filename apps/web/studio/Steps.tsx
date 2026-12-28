"use client";
import { useEffect, useState } from "react";
import { approvalOf, factOf, picturesToAsk, type FactKey, type HomeRecord } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "./context";
import css from "./Studio.module.css";

/** What a buyer looks for first. The fee only where there is an association to pay it to. */
const FIRST: FactKey[] = ["price", "livingArea", "rooms", "builtYear"];

type State = "done" | "todo" | "may";
/** The way from raw pictures to a finished page, with what is left to do at every step. */
export function Steps({ record }: { record: HomeRecord }) {
  const { library, circle, href } = useStudio();
  const { t, locale, format } = useStudioWords();
  const { steps: w } = workshopTexts(locale);
  const { id } = record.stored.listing;
  const { edit, home } = record;

  // The check of the texts needs the registers, which are large, so it comes a moment after the page.
  const [marked, setMarked] = useState<number>();
  useEffect(() => {
    let here = true;
    void import("@ljuset/domain/texts").then(({ groundOf, unsupported }) => {
      if (here) setMarked(unsupported(groundOf(library, record, edit, {}, new Date().getFullYear()), edit.vouched).reduce((n, x) => n + x.checked.length, 0));
    });
    return () => void (here = false);
  }, [library, record, edit]);

  const missing: FactKey[] = [...FIRST, ...(home.area || home.city || home.municipality ? [] : (["area"] as const)), ...(home.association || home.tenure === "Bostadsrätt" ? (["monthlyFee"] as const) : [])].filter((k) => (edit.set?.[k] ?? factOf(record.stored.listing, k)) === undefined && !(k === "price" && home.status === "coming"));
  const photos = home.media.filter((m) => m.kind === "photo" && library.media[m.id]).map((m) => m.id);
  const placed = new Set([home.hero, ...home.walk.flatMap((r) => r.media), ...home.surroundings]);
  const loose = photos.filter((m) => !placed.has(m)).length;
  const directed = !!edit.direction;
  const films = Object.keys(edit.films ?? {}).length;
  const texts = !!home.headline && home.description.length > 0;
  const yes = approvalOf(circle, id, picturesToAsk(library, record));
  const agreed = yes?.answer?.says === "yes" && !yes.since.length;

  const steps: { name: string; to: string; state: State; says: string }[] = [
    { name: w.facts, to: `hem-${id}.${["price", "monthlyFee", "area"].includes(missing[0]!) ? "sale" : missing[0] === "builtYear" ? "house" : missing.length ? "size" : "sale"}`, state: missing.length ? "todo" : "done", says: missing.length ? w.missing(missing.map((k) => (t.facts[k] ?? k).toLowerCase()).join(", ")) : w.complete },
    { name: w.pictures, to: `hem-${id}.pictures`, state: photos.length && !loose ? "done" : "todo", says: !photos.length ? w.noPictures : loose ? w.loose(loose) : w.count(photos.length) },
    { name: w.texts, to: `text-${id}`, state: texts && marked === 0 ? "done" : "todo", says: !texts ? w.noTexts : marked === undefined ? w.checking : marked ? w.marked(marked) : w.held },
    { name: w.direction, to: `regi-${id}`, state: directed ? "done" : "may", says: directed ? w.directed : w.byItself },
    { name: w.film, to: `film-${id}`, state: films ? "done" : "may", says: films ? w.films(films) : w.noFilm },
    { name: w.approval, to: `hem-${id}.approval`, state: agreed ? "done" : yes ? "todo" : "may", says: agreed ? w.agreed : !yes ? w.notAsked : !yes.answer ? w.waits : yes.answer.says === "changes" ? w.changes : w.since },
    { name: w.show, to: `hem-${id}.visible`, state: record.state === "open" ? "done" : "todo", says: t.homes.states[record.state] },
  ];
  const left = steps.filter((s) => s.state === "todo").length;
  return (
    <section className={css.steps} aria-labelledby="steps">
      <h2 id="steps">{w.title}</h2>
      <p className="soft">{left ? w.left(left) : w.ready}</p>
      <ol>
        {steps.map((s, i) => (
          <li key={s.to + i} data-state={s.state}>
            <a href={href(s.to)}>
              <span aria-hidden="true">{s.state === "done" ? "✓" : format.number(i + 1)}</span>
              <strong>{s.name}</strong>
              <span className="soft">
                {s.state === "done" && <span className="sr">{w.done} </span>}
                {s.says}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
