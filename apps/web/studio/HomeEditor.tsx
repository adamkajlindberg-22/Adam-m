"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { applyCommand, factOf, FACT_GROUPS, FACT_KEYS, factSpec, OWN, readDraft, records, tasksOf, type Draft, type DraftErrors, type ListingOverride, type Visibility } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import { useStudio, useStudioWords } from "./context";
import { Documents } from "./Documents";
import { FactField } from "./FactField";
import { MapSection } from "./MapSection";
import { PreviewSection } from "./people/PreviewSection";
import { Pictures } from "./Pictures";
import { TaskItem } from "./Tasks";
import { Viewings } from "./Viewings";
import css from "./Studio.module.css";

export interface SectionProps {
  edit: ListingOverride;
  onEdit: (edit: ListingOverride) => void;
}

/** Everything about one home, imported or Adam's own. Nothing is saved until he says so. */
export function HomeEditor({ id: known, part }: { id?: string; part?: string }) {
  const { library, drafts, send, busy, href } = useStudio();
  const { t, fact, format } = useStudioWords();
  const { routes } = useWords();
  const [fresh] = useState(() => `EGEN-${crypto.randomUUID()}`);
  const id = known ?? fresh;
  const record = records(library).find((r) => r.stored.listing.id === id);
  const own = !record || record.source === OWN;
  const listing = record?.stored.listing;
  const empty = (): Draft => ({ edit: record?.edit ?? { id }, text: {}, english: {} });
  const [draft, setDraft] = useState<Draft>(() => drafts.get(id) ?? empty());
  const [errors, setErrors] = useState<DraftErrors>({});
  const [dirty, setDirty] = useState(drafts.has(id));
  const tasks = tasksOf(library).filter((x) => x.id === id);

  const change = (next: Draft) => {
    drafts.set(id, next);
    setDraft(next);
    setDirty(true);
    setErrors({});
  };
  const onEdit = (edit: ListingOverride) => change({ ...draft, edit });
  const reset = () => {
    drafts.delete(id);
    setDraft(empty());
    setDirty(false);
    setErrors({});
  };
  async function save() {
    const { command, errors: found } = readDraft(library, id, listing, own, draft);
    setErrors(found);
    if (!command) {
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>("main [aria-invalid=true]");
        field?.closest("details")?.setAttribute("open", "");
        field?.focus();
      });
      return;
    }
    if (!(await send(command))) return;
    drafts.delete(id);
    setDirty(false);
    setDraft({ edit: applyCommand(library, command, new Date().toISOString()).edits.find((e) => e.id === id)!, text: {}, english: {} });
    if (!known) location.hash = href(`hem-${id}`);
  }
  // An answer to a question is saved at once, so what stands in the form must follow.
  const [seen, setSeen] = useState(library);
  if (seen !== library) {
    setSeen(library);
    if (!dirty) setDraft(empty());
  }

  const mine = (group: string) => (own ? 0 : FACT_KEYS.filter((k) => factSpec(k).group === group && draft.edit.set?.[k] !== undefined).length);
  const brief = (group: string): string => {
    const show = (k: (typeof FACT_KEYS)[number]) => {
      const v = draft.edit.set?.[k] ?? (listing && factOf(listing, k));
      return v === undefined ? [] : [fact(k, v)];
    };
    if (group === "sale") return show("price").concat(show("status")).join(", ");
    if (group === "size") return [...show("livingArea"), ...show("rooms").map((r) => (t.facts.rooms ? `${r} ${t.facts.rooms.toLowerCase()}` : r))].join(", ");
    if (group === "house") return show("builtYear").join("");
    if (group === "association") return show("association.name").join("");
    return "";
  };
  const media = [...(listing?.media ?? []), ...(draft.edit.pictures ?? [])];
  const answered = (draft.edit.questions ?? []).filter((q) => q.answered);
  const visible = record?.state === "open" && !!record.home.hero;

  return (
    <>
      <p className={css.up}>
        <a href={href("bostader")} className="quiet">
          {t.back}
        </a>
        {visible && !dirty ? (
          <Link href={routes.home(record!.home.slug)} className="quiet">
            {t.home.page}
          </Link>
        ) : (
          media.some((m) => m.kind === "photo") &&
          record && (
            <a href={href(`visa-${id}`)} className="quiet">
              {t.home.preview}
            </a>
          )
        )}
      </p>
      <h1 tabIndex={-1}>{listing?.address ?? t.home.create}</h1>
      {record && (
        <p className="soft">
          {t.homes.states[record.state]}. {own ? t.homes.from.own : t.homes.from.source}.{!media.length && ` ${t.homes.noPicture}.`}
        </p>
      )}

      {tasks.length > 0 && !dirty && (
        <ul className={css.here}>
          {tasks.map((task, i) => (
            <li key={`${task.kind}${i}`}>
              <TaskItem task={task} record={record!} />
            </li>
          ))}
        </ul>
      )}

      <form
        className={css.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <VisibilityChoice own={own} edit={draft.edit} missing={!!errors.sellerApprovedAt} onEdit={onEdit} />
        {FACT_GROUPS.map((group) => {
          const n = mine(group);
          return (
            <details key={group} className={css.section} open={!known && group === "sale"}>
              <summary>
                <h2>{t.home.sections[group]}</h2>
                <span className="soft">{brief(group)}</span>
                {n > 0 && <span className={css.flag}>{`${t.own} (${format.number(n)})`}</span>}
              </summary>
              <div className={css.facts}>
                {FACT_KEYS.filter((k) => factSpec(k).group === group && (own || !factSpec(k).ownOnly)).map((k) => (
                  <FactField key={k} field={k} listing={listing} own={own} draft={draft} error={errors[k]} onChange={change} />
                ))}
              </div>
              {group === "sale" && <Extras edit={draft.edit} onEdit={onEdit} />}
            </details>
          );
        })}
        <Pictures known={!!record} open={part === "pictures"} media={media} edit={draft.edit} onEdit={onEdit} />
        <Documents open={part === "documents"} fromSource={listing?.documents ?? []} edit={draft.edit} onEdit={onEdit} />
        <Viewings fromSource={listing?.viewings ?? []} edit={draft.edit} onEdit={onEdit} />
        <MapSection label={listing?.address ?? ""} fromSource={listing?.position} edit={draft.edit} onEdit={onEdit} />
        {known && record?.state === "draft" && <PreviewSection id={id} />}
        {answered.length > 0 && <Answers answered={answered} edit={draft.edit} onEdit={onEdit} />}
        {(dirty || !known) && (
          <div className={css.bar}>
            <p>{dirty ? t.unsaved : ""}</p>
            {dirty && (
              <button type="button" className={css.second} onClick={reset} disabled={busy}>
                {t.undo}
              </button>
            )}
            <button type="submit" className="action" disabled={busy}>
              {busy ? t.saving : t.save}
            </button>
          </div>
        )}
      </form>
    </>
  );
}

function VisibilityChoice({ own, edit, missing, onEdit }: SectionProps & { own: boolean; missing: boolean }) {
  const { t } = useStudioWords();
  const name = useId();
  const words = t.home.visible;
  const now: Visibility = edit.visibility ?? (own ? "draft" : "open");
  return (
    <fieldset className={css.visibility}>
      <legend>{t.home.sections.visible}</legend>
      {(own ? (["draft", "open", "hidden"] as const) : (["open", "hidden"] as const)).map((v) => (
        <label key={v}>
          <input type="radio" name={name} checked={now === v} onChange={() => onEdit({ ...edit, visibility: v })} />
          <span>{words[v]}</span>
        </label>
      ))}
      {own && now === "open" && (
        <div className={css.field}>
          <label htmlFor={`${name}-date`}>
            {words.approved}. {words.approvedOn}
          </label>
          <input id={`${name}-date`} type="date" value={edit.sellerApprovedAt?.slice(0, 10) ?? ""} aria-invalid={missing} aria-describedby={`${name}-why`} onChange={(e) => onEdit({ ...edit, sellerApprovedAt: e.target.value || undefined })} />
          <p id={`${name}-why`} className={missing ? css.error : "soft"}>
            {missing ? words.approvedNeeded : words.only}
          </p>
        </div>
      )}
    </fieldset>
  );
}

function Extras({ edit, onEdit }: SectionProps) {
  const { t } = useStudioWords();
  const id = useId();
  const extras = edit.mandatoryExtras ?? [];
  const put = (i: number, next: Partial<(typeof extras)[number]>) => onEdit({ ...edit, mandatoryExtras: extras.map((x, n) => (n === i ? { ...x, ...next } : x)) });
  return (
    <div className={css.extras}>
      <h3>{t.home.extras.title}</h3>
      {extras.map((x, i) => (
        <div key={i} className={css.row}>
          <div className={css.field}>
            <label htmlFor={`${id}-${i}`}>{t.home.extras.label}</label>
            <input id={`${id}-${i}`} value={x.label} onChange={(e) => put(i, { label: e.target.value })} />
          </div>
          <div className={css.field}>
            <label htmlFor={`${id}-${i}-kr`}>{t.home.extras.monthly}</label>
            <input id={`${id}-${i}-kr`} type="number" min={0} max={100000} value={x.monthly || ""} onChange={(e) => put(i, { monthly: Math.max(0, Number(e.target.value) || 0) })} />
          </div>
          <button type="button" className={css.small} onClick={() => onEdit({ ...edit, mandatoryExtras: extras.filter((_, n) => n !== i) })}>
            {t.remove}
            <span className="sr">: {x.label}</span>
          </button>
        </div>
      ))}
      <button type="button" className={css.second} onClick={() => onEdit({ ...edit, mandatoryExtras: [...extras, { label: "", monthly: 0 }] })}>
        {t.add}
      </button>
    </div>
  );
}

function Answers({ answered, edit, onEdit }: SectionProps & { answered: NonNullable<ListingOverride["questions"]> }) {
  const { t, locale } = useStudioWords();
  const id = useId();
  return (
    <details className={css.section}>
      <summary>
        <h2>{t.home.sections.answered}</h2>
      </summary>
      <div className={css.facts}>
        {answered.map((q) => (
          <div key={q.id} className={css.fact} data-wide>
            <div className={css.field}>
              <label htmlFor={`${id}-${q.id}`}>{q[locale]}</label>
              <textarea id={`${id}-${q.id}`} rows={2} value={q.answer ?? ""} onChange={(e) => onEdit({ ...edit, questions: edit.questions!.map((x) => (x.id === q.id ? { ...x, answer: e.target.value } : x)) })} />
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
