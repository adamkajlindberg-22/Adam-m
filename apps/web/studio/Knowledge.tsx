"use client";
import { useMemo, useState } from "react";
import { newId, pageOf, rateOn, type Rate } from "@ljuset/domain";
import { emptyLayer, entriesToCheck, ENTRIES, entriesOf, TOPICS, type Entry, type KnowledgeLayer, type Topic } from "@ljuset/domain/knowledge";
import { AREA_IDS, AREAS } from "@/lib/areas";
import { useStudio, useStudioWords } from "./context";
import { Choice, Field } from "./people/common";
import css from "./Studio.module.css";

const today = () => new Date().toISOString().slice(0, 10);
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20);

/** What the portal answers from, and the parts of it that are Adam's to decide. */
export function Knowledge() {
  const { library, send } = useStudio();
  const { p } = useStudioWords();
  const t = p.knowledge;
  const layer = library.guide ?? emptyLayer();
  const change = (next: Partial<KnowledgeLayer>) => send({ do: "guide", guide: { ...layer, ...next } });
  const due = entriesToCheck(library, today());
  return (
    <>
      <h1 tabIndex={-1}>{t.title}</h1>
      <p className="lead">{t.text}</p>
      <div className={css.form}>
        <details className={css.section} open={due.length > 0}>
          <summary>
            <h2>{t.check}</h2>
            <span className="soft">{due.length || t.checkNone}</span>
          </summary>
          {due.length > 0 && (
            <>
              <p className="soft">{t.checkText}</p>
              <ul className={css.lines}>
                {due.map(({ entry, lost }) => (
                  <li key={entry.id}>
                    <Answer entry={entry} layer={layer} change={change} lost={lost} open />
                  </li>
                ))}
              </ul>
            </>
          )}
        </details>
        <Areas layer={layer} change={change} />
        <Rates layer={layer} change={change} />
        <Answers layer={layer} change={change} />
      </div>
    </>
  );
}
interface Part {
  layer: KnowledgeLayer;
  change(next: Partial<KnowledgeLayer>): Promise<boolean>;
}

function Areas({ layer, change }: Part) {
  const { busy } = useStudio();
  const { t: s, p } = useStudioWords();
  const t = p.knowledge;
  const [told, setTold] = useState(() => Object.fromEntries(AREA_IDS.map((a) => [a, { sv: layer.areas[a]?.sv ?? "", en: layer.areas[a]?.en === layer.areas[a]?.sv ? "" : (layer.areas[a]?.en ?? "") }])));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void change({ areas: Object.fromEntries(AREA_IDS.flatMap((a) => (told[a]!.sv.trim() ? [[a, { sv: told[a]!.sv.trim(), en: told[a]!.en.trim() || told[a]!.sv.trim() }]] : []))) });
  };
  return (
    <details className={css.section}>
      <summary>
        <h2>{t.areas}</h2>
        <span className="soft">{t.areasText}</span>
      </summary>
      <form className={css.sheetForm} onSubmit={save}>
        {AREA_IDS.map((a) => (
          <div key={a} className={css.pair}>
            <Field label={AREAS[a].name} rows={4} max={2000} value={told[a]!.sv} onChange={(sv) => setTold({ ...told, [a]: { ...told[a]!, sv } })} />
            <Field label={`${AREAS[a].name}, ${t.english.toLocaleLowerCase()}`} rows={4} max={2000} hint={t.englishText} value={told[a]!.en} onChange={(en) => setTold({ ...told, [a]: { ...told[a]!, en } })} />
          </div>
        ))}
        <button type="submit" className={css.second} disabled={busy}>
          {s.save}
        </button>
      </form>
    </details>
  );
}

function Rates({ layer, change }: Part) {
  const { p } = useStudioWords();
  const t = p.knowledge;
  return (
    <details className={css.section}>
      <summary>
        <h2>{t.rates}</h2>
        <span className="soft">{t.ratesText}</span>
      </summary>
      <ul className={css.lines}>
        {Object.keys(t.rate).map((key) => (
          <li key={key}>
            <RateLine name={t.rate[key]!} rate={rateOn(key, today(), layer.rates)} layer={layer} change={change} />
          </li>
        ))}
      </ul>
    </details>
  );
}
function RateLine({ name, rate, layer, change }: { name: string; rate: Rate } & Part) {
  const { busy } = useStudio();
  const { t: s, p, format } = useStudioWords();
  const t = p.knowledge;
  const [open, setOpen] = useState(false);
  const share = rate.unit === "share";
  const own = layer.rates.includes(rate);
  const [told, setTold] = useState({ value: "", from: today(), url: "" });
  const [wrong, setWrong] = useState<"value" | "from" | "url">();
  const day = (d: string) => format.date(new Date(`${d}T12:00:00Z`));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(told.value.replace(/[\s%]|kr/g, "").replace(",", "."));
    const url = told.url.trim();
    const most = rate.unit === "SEK" ? 1e9 : 100;
    const bad = !told.value.trim() || !(n >= 0 && n <= most) ? "value" : !told.from ? "from" : !URL.canParse(url) || !url.startsWith("https://") ? "url" : undefined;
    setWrong(bad);
    if (bad) return;
    const source = { publisher: new URL(url).hostname.replace(/^www\./, ""), title: name, url, checkedAt: today() };
    const row: Rate = { key: rate.key, value: share ? Number((n / 100).toPrecision(8)) : n, unit: rate.unit, validFrom: told.from, source };
    if (await change({ rates: [...layer.rates.filter((r) => !(r.key === row.key && r.validFrom === row.validFrom)), row] })) setOpen(false);
  };
  return (
    <div className={css.stackTight}>
      <p>
        {name}: <strong>{share ? format.percent(rate.value, 2) : rate.unit === "percent" ? format.percent(rate.value / 100, 2) : format.money(rate.value)}</strong>{" "}
        <span className="soft">
          {rate.validFrom && `${t.since(day(rate.validFrom))}, `}
          <a href={pageOf(rate.source)} target="_blank" rel="noopener noreferrer">
            {rate.source.publisher}
          </a>
          {own && `, ${t.yours.toLocaleLowerCase()}`}
        </span>
      </p>
      {open ? (
        <form className={css.sheetForm} onSubmit={save} noValidate>
          <div className={css.facts}>
            <Field label={t.value[rate.unit] ?? rate.unit} value={told.value} max={14} error={wrong === "value" ? t.wrongValue : undefined} onChange={(value) => setTold({ ...told, value })} />
            <Field label={t.from} type="date" value={told.from} error={wrong === "from" ? t.wrongDay : undefined} onChange={(from) => setTold({ ...told, from })} />
            <Field label={t.where} type="url" value={told.url} max={1000} error={wrong === "url" ? t.wrongWhere : undefined} onChange={(url) => setTold({ ...told, url })} />
          </div>
          <div className={css.choices}>
            <button type="submit" className={css.second} disabled={busy}>
              {s.save}
            </button>
            <button type="button" className={css.small} onClick={() => setOpen(false)}>
              {t.cancel}
            </button>
          </div>
        </form>
      ) : (
        <div className={css.choices}>
          <button type="button" className={css.small} onClick={() => setOpen(true)}>
            {t.newRate}
            <span className="sr">: {name}</span>
          </button>
          {own && (
            <button type="button" className={css.small} disabled={busy} onClick={() => change({ rates: layer.rates.filter((r) => r !== rate) })}>
              {t.back}
              <span className="sr">: {name}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Answers({ layer, change }: Part) {
  const { p } = useStudioWords();
  const t = p.knowledge;
  const [sought, setSought] = useState("");
  const [fresh, setFresh] = useState(false);
  const all = useMemo(() => {
    const live = entriesOf(layer);
    return [...live, ...[...layer.entries, ...ENTRIES].filter((e, i, list) => layer.hidden.includes(e.id) && list.findIndex((x) => x.id === e.id) === i)];
  }, [layer]);
  const word = sought.trim().toLocaleLowerCase("sv");
  const found = word ? all.filter((e) => [e.title.sv, e.title.en, e.answer.sv, e.answer.en, ...e.questions.sv].some((x) => x.toLocaleLowerCase("sv").includes(word))) : all;
  return (
    <details className={css.section}>
      <summary>
        <h2>{t.answers}</h2>
        <span className="soft">{t.answersText(all.length - layer.hidden.length)}</span>
      </summary>
      <div className={css.sheetForm}>
        {fresh ? (
          <EntryForm layer={layer} change={change} done={() => setFresh(false)} />
        ) : (
          <div className={css.choices}>
            <button type="button" className={css.second} onClick={() => setFresh(true)}>
              {t.new}
            </button>
          </div>
        )}
        <Field label={t.search} type="search" value={sought} max={100} onChange={setSought} />
      </div>
      {!found.length && <p className="soft">{t.noMatch}</p>}
      {TOPICS.map((topic) => {
        const some = found.filter((e) => e.topic === topic);
        return some.length ? (
          <section key={topic}>
            <h3>{t.topics[topic]}</h3>
            <ul className={css.lines}>
              {some.map((e) => (
                <li key={e.id}>
                  <Answer entry={e} layer={layer} change={change} />
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </details>
  );
}

function Answer({ entry: e, layer, change, lost, open = false }: { entry: Entry; lost?: string[]; open?: boolean } & Part) {
  const { busy } = useStudio();
  const { p, locale, format } = useStudioWords();
  const t = p.knowledge;
  const [edit, setEdit] = useState(false);
  const own = layer.entries.some((x) => x.id === e.id);
  const seeded = ENTRIES.some((x) => x.id === e.id);
  const hidden = layer.hidden.includes(e.id);
  const others = layer.entries.filter((x) => x.id !== e.id);
  /** Read again and found to hold: the answer keeps its words and gets today's date. */
  const still = () => {
    const again = <S extends { checkedAt: string }>(s: S): S => ({ ...s, checkedAt: today() });
    return change({ entries: [...others, { ...e, ...(e.source ? { source: again(e.source) } : {}), ...(e.more ? { more: e.more.map(again) } : {}) }] });
  };
  if (edit) return <EntryForm entry={e} layer={layer} change={change} done={() => setEdit(false)} />;
  return (
    <details open={open}>
      <summary>
        {e.title[locale]}
        {(hidden || own) && <span className="soft"> {hidden ? t.hiddenNow : seeded ? t.changedByAdam : t.byAdam}</span>}
      </summary>
      <div className={css.stackTight}>
        <p>{e.answer[locale]}</p>
        {e.detail[locale] && <p className="soft">{e.detail[locale]}</p>}
        {[e.source, ...(e.more ?? [])].map(
          (s) =>
            s && (
              <p key={s.url} className="soft">
                <a href={pageOf(s)} target="_blank" rel="noopener noreferrer">
                  {s.publisher}, {s.title}
                </a>
                , {format.date(new Date(`${s.checkedAt.slice(0, 10)}T12:00:00Z`))}
              </p>
            ),
        )}
        {lost && lost.length > 0 && (
          <div className={css.warn}>
            <p>{t.gone}</p>
            {lost.map((x) => (
              <blockquote key={x} lang="sv">
                {x}
              </blockquote>
            ))}
          </div>
        )}
        <div className={css.choices}>
          {open && (
            <button type="button" className={css.second} disabled={busy} onClick={still}>
              {t.still}
            </button>
          )}
          <button type="button" className={css.small} onClick={() => setEdit(true)}>
            {t.edit}
          </button>
          {seeded || hidden ? (
            <button type="button" className={css.small} disabled={busy} onClick={() => change({ hidden: hidden ? layer.hidden.filter((x) => x !== e.id) : [...layer.hidden, e.id] })}>
              {hidden ? t.show : t.hide}
            </button>
          ) : null}
          {own && (
            <button type="button" className={css.small} disabled={busy} onClick={() => change({ entries: others, hidden: layer.hidden.filter((x) => seeded || x !== e.id) })}>
              {seeded ? t.original : t.drop}
            </button>
          )}
        </div>
      </div>
    </details>
  );
}

function EntryForm({ entry, layer, change, done }: { entry?: Entry; done(): void } & Part) {
  const { busy } = useStudio();
  const { t: s, p } = useStudioWords();
  const t = p.knowledge;
  const english = (key: "title" | "answer" | "detail") => (entry && entry[key].en !== entry[key].sv ? entry[key].en : "");
  const [told, setTold] = useState({
    topic: entry?.topic ?? ("association" as Topic),
    title: entry?.title.sv ?? "",
    asked: entry?.questions.sv.join("\n") ?? "",
    answer: entry?.answer.sv ?? "",
    detail: entry?.detail.sv ?? "",
    titleEn: english("title"),
    answerEn: english("answer"),
    detailEn: english("detail"),
    url: entry?.source?.url ?? "",
  });
  const [wrong, setWrong] = useState<"need" | "url">();
  const field = (name: keyof typeof told, label: string, rows?: number, hint?: string) => <Field label={label} rows={rows} max={rows ? 3000 : 200} hint={hint} value={told[name]} onChange={(v) => setTold({ ...told, [name]: v })} />;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = told.url.trim();
    const [title, answer, detail] = [told.title.trim(), told.answer.trim(), told.detail.trim()];
    const bad = !title || !answer || !lines(told.asked).length ? "need" : url && !(URL.canParse(url) && url.startsWith("https://")) ? "url" : undefined;
    setWrong(bad);
    if (bad) return;
    const same = entry?.source && entry.source.url === url;
    const next: Entry = {
      id: entry?.id ?? `adam-${newId()}`,
      topic: told.topic,
      title: { sv: title, en: told.titleEn.trim() || title },
      answer: { sv: answer, en: told.answerEn.trim() || answer },
      detail: { sv: detail, en: told.detailEn.trim() || detail },
      questions: { sv: lines(told.asked), en: entry?.questions.en ?? [] },
      ...(url ? { source: same ? { ...entry.source!, checkedAt: today() } : { publisher: new URL(url).hostname.replace(/^www\./, ""), title, url, checkedAt: today() } } : {}),
      ...(same && entry.more ? { more: entry.more } : {}),
      ...(entry?.validFrom ? { validFrom: entry.validFrom } : {}),
      checkEveryDays: entry?.checkEveryDays ?? 180,
    };
    if (await change({ entries: [...layer.entries.filter((x) => x.id !== next.id), next] })) done();
  };
  return (
    <form className={css.sheetForm} onSubmit={save} noValidate>
      <div className={css.facts}>
        <Choice label={t.topic} value={told.topic} options={TOPICS.map((x) => [x, t.topics[x]] as const)} onChange={(topic) => setTold({ ...told, topic: topic as Topic })} />
        {field("title", t.heading)}
      </div>
      {field("asked", t.asked, 3)}
      {field("answer", t.answer, 3)}
      {field("detail", t.detail, 4)}
      <Field label={t.where} type="url" max={1000} value={told.url} error={wrong === "url" ? t.wrongWhere : undefined} onChange={(url) => setTold({ ...told, url })} />
      <details>
        <summary>{t.english}</summary>
        <p className="soft">{t.englishText}</p>
        <div className={css.sheetForm}>
          {field("titleEn", t.heading)}
          {field("answerEn", t.answer, 3)}
          {field("detailEn", t.detail, 4)}
        </div>
      </details>
      {wrong === "need" && (
        <p className={css.error} role="alert">
          {t.need}
        </p>
      )}
      <div className={css.choices}>
        <button type="submit" className={css.second} disabled={busy}>
          {s.save}
        </button>
        <button type="button" className={css.small} onClick={done}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
