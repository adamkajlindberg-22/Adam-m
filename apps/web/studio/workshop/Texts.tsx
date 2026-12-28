"use client";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { AREA_NAMES, englishText, factOf, isWords, OWN, readFact, writeFact, type FactKey, type FactValues, type Vouch } from "@ljuset/domain";
import { checkText, cleanDraft, describe, describeArea, factSheet, figuresApart, groundOf, headlines, points, SALES, without, type Checked, type Claim, type Ground, type Line, type Proof } from "@ljuset/domain/texts";
import { OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import { useDraft } from "../useDraft";
import studio from "../Studio.module.css";
import { SaveBar } from "./SaveBar";
import css from "./Texts.module.css";

const PARTS = ["headline", "highlights", "description", "area"] as const;
type Part = (typeof PARTS)[number];
const KINDS = ["areaTexts.about", "areaTexts.service", "areaTexts.transport", "areaTexts.other", "areaTexts.parking"] as const;
type Kind = (typeof KINDS)[number];
type Work = ReturnType<typeof useDraft>;

const needsLook = (c: Checked) => c.state === "open" || c.state === "against";
/** A few facts that are typed but not saved count as well. Those that cannot be read are left until they can. */
const typed = (text: Work["draft"]["text"]): FactValues =>
  Object.fromEntries(
    Object.entries(text).flatMap(([key, value]) => {
      try {
        const read = readFact(key as FactKey, value!);
        return read === undefined ? [] : [[key, read]];
      } catch {
        return [];
      }
    }),
  );

/** The texts of a home: a draft from the facts, and every claim held against what is known. */
export function Texts({ id }: { id: string }) {
  const { library, href } = useStudio();
  const { locale, format } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const work = useDraft(id);
  const { record, draft, listing } = work;
  const [part, setPart] = useState<Part>("headline");
  const [kind, setKind] = useState<Kind>("areaTexts.about");
  const chosen = useId();

  const valueOf = (key: FactKey) => draft.text[key] ?? writeFact(key, draft.edit.set?.[key] ?? (listing && factOf(listing, key)));
  const facts = JSON.stringify(Object.entries(draft.text).filter(([k]) => !SALES.includes(k as FactKey)));
  const ground = useMemo(
    () => record && groundOf(library, record, draft.edit, typed(Object.fromEntries(JSON.parse(facts) as [string, string][])), new Date().getFullYear()),
    [library, record, draft.edit, facts],
  );
  const said = Object.fromEntries(SALES.map((k) => [k, valueOf(k)])) as Record<FactKey, string>;
  const later = useDeferredValue(JSON.stringify(said));
  const checked = useMemo(() => {
    const now = JSON.parse(later) as Record<FactKey, string>;
    return Object.fromEntries(SALES.map((k) => [k, ground ? checkText(now[k], ground, draft.edit.vouched) : []])) as unknown as Record<FactKey, Checked[]>;
  }, [later, ground, draft.edit.vouched]);
  if (!record || !ground) return null;

  const marks = (keys: readonly FactKey[]) => keys.reduce((n, k) => n + checked[k].filter(needsLook).length, 0);
  const keysOf = (p: Part): readonly FactKey[] => (p === "area" ? KINDS : [p]);
  const field: FactKey = part === "area" ? kind : part;
  return (
    <>
      <p className={studio.up}>
        <a href={href(`hem-${id}`)} className="quiet">
          {w.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{w.title}</h1>
      <p className="soft">{listing?.address}</p>
      <div className={css.tabs} role="group" aria-label={w.title}>
        {PARTS.map((p) => {
          const n = marks(keysOf(p));
          return (
            <button key={p} type="button" aria-pressed={p === part} onClick={() => setPart(p)}>
              {w.parts[p]}
              {n > 0 && (
                <span className={css.count}>
                  <span aria-hidden="true">{format.number(n)}</span>
                  <span className="sr">, {w.marked(n)}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {part === "area" && (
        <div className={`${studio.field} ${css.kind}`}>
          <label htmlFor={chosen}>{w.kind}</label>
          <select id={chosen} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {marks([k]) ? `${w.kinds[k]} (${w.marked(marks([k]))})` : w.kinds[k]}
              </option>
            ))}
          </select>
        </div>
      )}
      <OneText key={field} id={id} field={field} name={part === "area" ? w.kinds[kind] : w.parts[part]} text={said[field]} checked={checked[field]} ground={ground} work={work} />
      <SaveBar work={work} id={id} />
    </>
  );
}

function OneText({ id, field, name, text, checked, ground, work }: { id: string; field: FactKey; name: string; text: string; checked: Checked[]; ground: Ground; work: Work }) {
  const { library } = useStudio();
  const { locale } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const { draft, change, listing, own } = work;
  const area = useRef<HTMLTextAreaElement>(null);
  const [before, setBefore] = useState<{ sv: string; en: string }>();
  const words = useId();

  const saved = own ? listing && factOf(listing, field) : (draft.edit.set?.[field] ?? (listing && factOf(listing, field)));
  const english = draft.english[field] ?? englishText(library, draft.edit, field, saved);
  const type = (next: string) => change({ ...draft, text: { ...draft.text, [field]: next } });
  const both = (sv: string, en: string) => change({ ...draft, text: { ...draft.text, [field]: sv }, english: { ...draft.english, [field]: en } });
  const replace = (sv: string, en: string) => {
    if (text.trim()) setBefore({ sv: text, en: english });
    both(sv, en);
  };
  const gap = field === "highlights" ? "\n" : "\n\n";
  const add = (l: Line) => both([text.trim(), l.sv].filter(Boolean).join(gap), english.trim() || !text.trim() ? [english.trim(), l.en].filter(Boolean).join(gap) : english);
  const vouch = (sentence: string, how?: string) => {
    const rest = Object.fromEntries(Object.entries(draft.edit.vouched ?? {}).filter(([s]) => s !== sentence)) as Record<string, Vouch>;
    const next = how ? { ...rest, [sentence]: { how, at: new Date().toISOString() } } : rest;
    change({ ...draft, edit: { ...draft.edit, vouched: Object.keys(next).length ? next : undefined } });
  };
  const cut = ({ at }: Checked) => {
    const left = without(text, english, at);
    replace(left.sv, left.en);
    area.current?.focus();
  };
  const show = (c: Checked) => {
    area.current?.focus();
    area.current?.setSelectionRange(c.at[0], c.at[1]);
    area.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const apart = english.trim() ? figuresApart(text, english) : [];

  return (
    <div className={css.work}>
      <div className={css.write}>
        <div className={studio.field}>
          <label htmlFor={words}>{name}</label>
          <Marked id={words} ref={area} text={text} checked={checked} lang="sv" placeholder={w.empty} onChange={type} />
        </div>
        {before && before.sv !== text && (
          <button type="button" className={studio.small} onClick={() => (both(before.sv, before.en), setBefore(undefined))}>
            {w.draft.back}
          </button>
        )}
      </div>
      <Check id={id} checked={checked} onShow={show} onCut={cut} onVouch={vouch} />
      {isWords(field) && !!text.trim() && (
          <div className={css.english}>
          <div className={studio.field}>
            <label htmlFor={`${words}-en`}>{w.english.title}</label>
            <textarea id={`${words}-en`} lang="en" rows={3} value={english} aria-describedby={`${words}-en-hint`} onChange={(e) => change({ ...draft, english: { ...draft.english, [field]: e.target.value } })} />
            <p id={`${words}-en-hint`} className={apart.length ? studio.error : "soft"}>
              {apart.length ? w.english.apart(apart.join(", ")) : !english.trim() ? w.english.missing : field === "headline" ? "" : w.english.hint}
            </p>
          </div>
          </div>
        )}
      <Drafts field={field} ground={ground} text={text} onUse={replace} onAdd={add} />
    </div>
  );
}

/** A text field whose marked words are underlined. The words lie behind the field, in the same type, so that both break alike. */
function Marked({ id, ref, text, checked, lang, placeholder, onChange }: { id: string; ref: React.Ref<HTMLTextAreaElement>; text: string; checked: Checked[]; lang: string; placeholder: string; onChange(text: string): void }) {
  const marks = checked.filter(needsLook).flatMap((c) => c.claims.filter((x) => x.state !== "supported"));
  const pieces: React.ReactNode[] = [];
  let from = 0;
  for (const m of marks) {
    // While someone types, the marks are those of the text a moment ago.
    if (m.at[0] < from || text.slice(m.at[0], m.at[1]).trim() !== m.words) continue;
    pieces.push(text.slice(from, m.at[0]), <mark key={m.at[0]} data-state={m.state}>{text.slice(m.at[0], m.at[1])}</mark>);
    from = m.at[1];
  }
  pieces.push(text.slice(from));
  return (
    <div className={css.marked}>
      <div aria-hidden="true">{pieces}{"\n"}</div>
      <textarea ref={ref} id={id} lang={lang} value={text} placeholder={placeholder} spellCheck onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** What a claim rests on, or what speaks against it, in words. */
function useProof() {
  const { locale, t, fact, format } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const km = (n: number) => (n < 1 ? `${Math.round(n * 10) * 100}\u00a0m` : `${format.decimal(Math.round(n * 10) / 10)}\u00a0km`);
  return (p: Proof): string => {
    switch (p.kind) {
      case "fact":
        return w.proof.fact(t.facts[p.key] ?? p.key, fact(p.key, p.value));
      case "picture":
        return w.proof.picture(p.text);
      case "rooms":
        return w.proof.rooms(p.count);
      case "report":
        return w.proof.report(p.year, p.debt === undefined ? undefined : format.money(p.debt), p.saving === undefined ? undefined : format.money(p.saving));
      case "school":
        return w.proof.school(p.name, p.years?.replace("-", "–") ?? "", km(p.km ?? 0));
      case "station":
        return w.proof.station(p.name, p.train, km(p.km));
      case "place":
        return w.proof.place(p.name, km(p.km));
      case "register":
        return w.proof.people(AREA_NAMES[p.area], format.number(p.value), p.period);
      case "adam":
        return w.proof.adam;
    }
  };
}

function Check({ id, checked, onShow, onCut, onVouch }: { id: string; checked: Checked[]; onShow(c: Checked): void; onCut(c: Checked): void; onVouch(sentence: string, how?: string): void }) {
  const { href } = useStudio();
  const { locale } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const say = useProof();
  const open = checked.filter(needsLook);
  const settled = checked.filter((c) => c.state === "settled");
  const held = checked.flatMap((c) => c.claims.filter((x) => x.state === "supported" && x.proof));
  return (
    <section className={css.check} aria-label={w.check.title}>
      <h2>{w.check.title}</h2>
      {!open.length && <p>{checked.some((c) => c.claims.length) ? w.check.good : w.check.nothing}</p>}
      <ul className={css.found}>
        {open.map((c) => (
          <Finding key={c.at[0]} c={c} fix={factToFix(id, c, href)} onShow={() => onShow(c)} onCut={() => onCut(c)} onVouch={(how) => onVouch(c.sentence, how)} />
        ))}
      </ul>
      {settled.length > 0 && (
        <details className={css.more}>
          <summary>{w.check.vouched(settled.length)}</summary>
          <ul>
            {settled.map((c) => (
              <li key={c.at[0]}>
                <p>{w.check.quote(c.sentence)}</p>
                <p className="soft">{c.vouch!.how}</p>
                <button type="button" className={studio.small} onClick={() => onVouch(c.sentence)}>
                  {w.check.unvouch}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {held.length > 0 && (
        <details className={css.more}>
          <summary>{w.check.supported(held.length)}</summary>
          <dl>
            {held.map((x, i) => (
              <div key={i}>
                <dt>{x.words}</dt>
                <dd className="soft">{say(x.proof!)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}

const GROUP: Partial<Record<FactKey, string>> = { price: "sale", monthlyFee: "sale", feeIncludes: "sale", operatingCost: "sale", builtYear: "house", heating: "house", energyClass: "house", renovations: "house", "association.name": "association", "association.homes": "association", "association.about": "association", "association.renovations": "association" };
/** Where the fact that speaks against a claim can be changed, if it is the fact that is wrong. */
const factToFix = (id: string, c: Checked, href: (v: string) => string) => {
  const proof = c.claims.find((x) => x.state === "against" && x.proof?.kind === "fact")?.proof;
  return proof?.kind === "fact" ? href(`hem-${id}.${GROUP[proof.key] ?? "size"}`) : undefined;
};

function Finding({ c, fix, onShow, onCut, onVouch }: { c: Checked; fix?: string; onShow(): void; onCut(): void; onVouch(how: string): void }) {
  const { locale } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const say = useProof();
  const field = useId();
  const [asking, setAsking] = useState(false);
  const [how, setHow] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => void (asking && input.current?.focus()), [asking]);
  // The same reason about the same thing is said once.
  const reasons = new Map<string, { claims: Claim[]; why: string; proof?: string }>();
  for (const x of c.claims) {
    if (x.state === "supported") continue;
    const why = w.why[x.why!];
    const proof = x.proof && say(x.proof);
    const key = `${why}${proof ?? ""}`;
    reasons.set(key, { why, proof, claims: [...(reasons.get(key)?.claims ?? []), x] });
  }
  return (
    <li data-state={c.state}>
      <p className={css.sentence}>{w.check.quote(c.sentence)}</p>
      {[...reasons.values()].map((r) => (
        <p key={r.why + (r.proof ?? "")} className={css.reason}>
          <strong>{[...new Set(r.claims.map((x) => x.words))].join(", ")}:</strong> {r.why}
          {r.proof && <span className="soft"> {r.proof}</span>}
        </p>
      ))}
      {asking ? (
        <form
          className={css.vouch}
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (how.trim()) onVouch(how.trim().slice(0, 300));
          }}
        >
          <div className={studio.field}>
            <label htmlFor={field}>{w.check.how}</label>
            <input ref={input} id={field} value={how} maxLength={300} aria-describedby={`${field}-hint`} onChange={(e) => setHow(e.target.value)} />
            <p id={`${field}-hint`} className="soft">
              {w.check.howHint}
            </p>
          </div>
          <p className={studio.choices}>
            <button type="submit" className={studio.second} disabled={!how.trim()}>
              {w.check.keep}
            </button>
            <button type="button" className={studio.small} onClick={() => setAsking(false)}>
              {w.check.cancel}
            </button>
          </p>
        </form>
      ) : (
        <p className={css.acts}>
          <button type="button" className={studio.small} onClick={onShow}>
            {w.check.show}
          </button>
          <button type="button" className={studio.small} onClick={onCut}>
            {w.check.cut}
          </button>
          {c.state === "open" && (
            <button type="button" className={studio.small} onClick={() => setAsking(true)}>
              {w.check.know}
            </button>
          )}
          {fix && (
            <a href={fix} className={studio.small}>
              {w.check.fix}
            </a>
          )}
        </p>
      )}
    </li>
  );
}

function Drafts({ field, ground, text, onUse, onAdd }: { field: FactKey; ground: Ground; text: string; onUse(sv: string, en: string): void; onAdd(l: Line): void }) {
  const { library } = useStudio();
  const { locale } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const say = useProof();
  const english = (s: string) => library.english[s] ?? OVERRIDES_IN_ENGLISH[s];
  const own = ground.area && library.guide?.areas[ground.area];
  const lines = field === "headline" ? headlines(ground) : field === "highlights" ? points(ground).filter((p) => !text.includes(p.sv)) : [];
  const paragraphs = field === "description" ? describe(ground, english) : field === "areaTexts.about" ? describeArea(ground, own?.sv ? own : undefined) : [];
  const part = field === "headline" ? "headline" : field === "description" ? "description" : field === "areaTexts.about" ? "area" : undefined;
  if (!part && !lines.length) return null;
  const join = (l: "sv" | "en") => {
    const all = paragraphs.map((p) => p.map((x) => x[l]).filter(Boolean).join(" "));
    // Half an English text would be taken for the whole.
    return l === "sv" || all.every(Boolean) ? all.join("\n\n") : "";
  };
  const proofs = [...new Set(paragraphs.flat().flatMap((l) => l.proof.map(say)))];
  return (
    <section className={css.drafts} aria-label={w.draft.title}>
      <h2>{w.draft.title}</h2>
      {lines.length > 0 && (
        <>
          <p className="soft">{field === "headline" ? w.draft.pick : w.draft.add}</p>
          <ul className={css.lines}>
            {lines.map((l) => (
              <li key={l.sv}>
                <button type="button" lang="sv" aria-pressed={field === "headline" ? text.trim() === l.sv : undefined} onClick={() => (field === "headline" ? onUse(l.sv, l.en) : onAdd(l))}>
                  {l.sv}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {paragraphs.length > 0 && (
        <>
          <p className="soft">{w.draft.text}</p>
          <div className={css.draft} lang="sv">
            {paragraphs.map((p, i) => (
              <p key={i}>{p.map((l) => l.sv).join(" ")}</p>
            ))}
          </div>
          <p className={studio.choices}>
            <button type="button" className={studio.second} onClick={() => onUse(join("sv"), join("en"))}>
              {w.draft.use}
            </button>
          </p>
          <details className={css.more}>
            <summary>{w.draft.sources}</summary>
            <ul>
              {proofs.map((p) => (
                <li key={p} className="soft">
                  {p}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {part && !lines.length && !paragraphs.length && <p>{w.draft.none}</p>}
      {part && <Writer part={part} ground={ground} onUse={onUse} />}
    </section>
  );
}

/** A draft from a model. Only shown when there is one to ask and money left for it. */
function Writer({ part, ground, onUse }: { part: "headline" | "description" | "area"; ground: Ground; onUse(sv: string, en: string): void }) {
  const { gateway } = useStudio();
  const { locale } = useStudioWords();
  const { texts: w } = workshopTexts(locale);
  const [can, setCan] = useState(false);
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ sv: string; en: string; removed: number }>();
  const [said, setSaid] = useState("");
  const asked = useRef(0);
  const field = useId();
  useEffect(() => {
    let here = true;
    gateway.canWrite?.().then(
      (yes) => here && setCan(yes),
      () => {},
    );
    return () => void (here = false);
  }, [gateway]);
  if (!can || !gateway.write) return null;
  const ask = async () => {
    const turn = ++asked.current;
    setBusy(true);
    setSaid("");
    const got = await gateway.write!({ sheet: factSheet(ground), part, ...(wish.trim() ? { wish: wish.trim() } : {}) }).catch(() => ({ why: "off" as const }));
    if (turn !== asked.current) return;
    setBusy(false);
    if ("why" in got) return setSaid(w.ai[got.why]);
    const clean = cleanDraft(got, ground);
    setMade(clean.sv ? clean : undefined);
    setSaid(clean.sv ? (clean.removed ? w.ai.removed(clean.removed) : "") : w.ai.nothing);
  };
  const options = part === "headline" ? (made?.sv.split(/\n{2,}/) ?? []) : [];
  const inEnglish = made?.en.split(/\n{2,}/) ?? [];
  return (
    <div className={css.ai}>
      <h3>{w.ai.title}</h3>
      <p className="soft">{w.ai.text}</p>
      <div className={studio.field}>
        <label htmlFor={field}>{w.ai.wish}</label>
        <input id={field} value={wish} maxLength={300} aria-describedby={`${field}-hint`} onChange={(e) => setWish(e.target.value)} />
        <p id={`${field}-hint`} className="soft">
          {w.ai.wishHint}
        </p>
      </div>
      <p className={studio.choices}>
        <button type="button" className={studio.second} disabled={busy} onClick={ask}>
          {busy ? w.ai.asking : made ? w.ai.again : w.ai.ask}
        </button>
        {busy && (
          <button type="button" className={studio.small} onClick={() => (asked.current++, setBusy(false))}>
            {w.ai.stop}
          </button>
        )}
      </p>
      <p role="status">{said}</p>
      {made && !busy && (
        <>
          <p className={studio.flag}>{w.ai.note}</p>
          {part === "headline" ? (
            <ul className={css.lines}>
              {options.map((o, i) => (
                <li key={o}>
                  <button type="button" lang="sv" onClick={() => onUse(o, options.length === inEnglish.length ? inEnglish[i]! : "")}>
                    {o}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className={css.draft} lang="sv">
                {made.sv.split(/\n{2,}/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
              <p className={studio.choices}>
                <button type="button" className={studio.second} onClick={() => onUse(made.sv, made.en)}>
                  {w.draft.use}
                </button>
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
