"use client";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import type { Answered, HomeSummary } from "@ljuset/domain";
import type { Cite, Next, Part } from "@ljuset/concierge";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Altered } from "@/components/Altered";
import { Photo } from "@/components/Photo";
import { AREAS } from "@/lib/areas";
import { saved } from "@/lib/saved-store";
import { useWords } from "@/lib/words";
import css from "./Ask.module.css";

interface Props {
  question: string;
  answer: Answered;
  homes: HomeSummary[];
  onAsk: (question: string) => void;
  /** Sends this one question to Adam. Missing for whoever works here. */
  onAdam?: () => void;
  sent?: boolean;
}

/** The question, the answer and, beside it, where each thing stands. */
export function AnswerBlock({ question, answer, homes, onAsk, onAdam, sent }: Props) {
  const { locale } = useWords();
  const k = knowledgeTexts(locale).ask;
  const id = useId();
  const sources = answer.sources as Cite[][];
  return (
    <article className={css.turn} aria-labelledby={`${id}-q`}>
      <h2 id={`${id}-q`} className={css.question}>
        {question}
      </h2>
      <div className={css.answer}>
        <Paragraphs text={answer.text} source={(n) => document.getElementById(`${id}-${n}`)?.focus()} />
        {(answer.parts as Part[]).map((p, i) => (
          <PartBlock key={i} part={p} homes={homes} onAsk={onAsk} />
        ))}
        <p className={css.by}>{answer.by === "ai" ? k.by.ai : k.by.sources}</p>
        <NextStep next={answer.next as Next | undefined} homes={homes} onAdam={onAdam} sent={sent} />
      </div>
      {sources.length > 0 && (
        <ol className={css.sources} aria-label={knowledgeTexts(locale).source.title}>
          {sources.map((group, i) => (
            <li key={i} id={`${id}-${i + 1}`} tabIndex={-1}>
              <span aria-hidden="true">{i + 1}</span>
              <div>
                {group.map((c, j) => (
                  <SourceLine key={j} cite={c} homes={homes} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

/** The words as they are written, with the marks that lead to the sources. */
export function Paragraphs({ text, source }: { text: string; source?: (n: number) => void }) {
  const { locale } = useWords();
  const title = knowledgeTexts(locale).source.title;
  return text.split(/\n{2,}/).map((p, i) => (
    <p key={i} className={i === 0 ? "lead" : undefined}>
      {p.split(/(\s*\[\d+\])/).map((bit, j): ReactNode => {
        const n = /^\s*\[(\d+)\]$/.exec(bit)?.[1];
        if (!n) return bit;
        return source ? (
          <button key={j} type="button" className={css.mark} aria-label={`${title} ${n}`} onClick={() => source(Number(n))}>
            {n}
          </button>
        ) : (
          <sup key={j}>{n}</sup>
        );
      })}
    </p>
  ));
}

function SourceLine({ cite: c, homes }: { cite: Cite; homes: HomeSummary[] }) {
  const { format, routes, locale } = useWords();
  const k = knowledgeTexts(locale).source;
  const home = homes.find((h) => h.id === c.listingId);
  const day = c.date && format.date(new Date(c.date.length === 10 ? `${c.date}T12:00:00Z` : c.date));
  const about = [c.publisher !== c.title && c.publisher, c.page && k.page(c.page), c.scanned && k.scanned, day && (c.kind === "document" ? k.dated(day) : c.kind === "home" ? k.fetched(day) : k.checked(day))].filter(Boolean).join(", ");
  const href = c.kind === "document" && c.url && c.page ? `${c.url}#page=${c.page}` : c.url;
  return (
    <p>
      {c.kind === "home" && home ? (
        <Link href={routes.home(home.slug)}>{c.title}</Link>
      ) : c.kind === "agent" && !c.url ? (
        <Link href={routes.agent}>{c.title}</Link>
      ) : href ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {c.title}
        </a>
      ) : (
        c.title
      )}
      {about && <small>{about}</small>}
    </p>
  );
}

function PartBlock({ part: p, homes, onAsk }: { part: Part; homes: HomeSummary[]; onAsk: (question: string) => void }) {
  const { say, format, routes, locale } = useWords();
  const words = knowledgeTexts(locale);
  const k = words.ask;
  const homeOf = (slug?: string) => homes.find((h) => h.slug === slug);
  switch (p.kind) {
    case "cost": {
      const t = say.home.calculator.parts;
      const rows = [
        [t.interest, p.parts.interest],
        [t.amortisation, p.parts.amortisation],
        [t.fee, p.parts.fee],
        [t.operating, p.parts.operating],
      ] as const;
      return (
        <figure className={css.part}>
          <figcaption>{k.perMonth}</figcaption>
          <p className={css.sum}>{format.money(p.total)}</p>
          <dl>
            {rows.map(([label, v]) =>
              v > 0 ? (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{format.money(v)}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </figure>
      );
    }
    case "association": {
      const t = words.association;
      const f = p.figures;
      const rows = [
        [t.debt, f.debtPerArea && format.money(f.debtPerArea)],
        [t.fee, f.feePerArea && format.money(f.feePerArea)],
        [t.saving, f.savingPerArea !== undefined && format.money(f.savingPerArea)],
        [t.sensitivity, f.interestSensitivity && format.percent(f.interestSensitivity / 100, 1)],
      ] as const;
      return (
        <figure className={css.part}>
          <figcaption>
            {t.title}, {p.year}
          </figcaption>
          <dl>
            {rows.map(([label, v]) =>
              v ? (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{v}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </figure>
      );
    }
    case "near":
      return (
        <figure className={css.part}>
          <dl>
            {p.places.map((x) => (
              <div key={`${x.of}${x.name}`}>
                <dt>{x.name}</dt>
                <dd>{x.km < 0.95 ? `${Math.max(50, Math.round(x.km * 20) * 50)}\u00a0m` : `${format.decimal(x.km)}\u00a0km`}</dd>
              </div>
            ))}
          </dl>
        </figure>
      );
    case "picture": {
      const home = homeOf(p.slug);
      return (
        <figure className={css.picture}>
          <div>
            <Photo picture={p.picture} sizes="(min-width: 60rem) 44rem, 100vw" />
            <Altered picture={p.picture} place="above" />
          </div>
          <figcaption>{home ? <Link href={routes.home(home.slug)}>{home.address}</Link> : k.picture}</figcaption>
        </figure>
      );
    }
    case "homes":
      return (
        <ul className={css.homes}>
          {p.slugs.flatMap((slug) => {
            const h = homeOf(slug);
            if (!h) return [];
            return [
              <li key={slug}>
                <Link href={routes.home(slug)}>
                  <Photo picture={h.hero} sizes="8rem" focus={h.heroFocus} alt="" />
                  <span>
                    <strong lang="sv">{h.address}</strong>
                    <small>{[h.municipality, h.roomCount && say.facts.roomCount(format.decimal(h.roomCount)), h.livingArea && `${format.decimal(h.livingArea)} m²`, h.price && format.money(h.price)].filter(Boolean).join(", ")}</small>
                  </span>
                </Link>
              </li>,
            ];
          })}
        </ul>
      );
    case "topics":
      return <Suggestions questions={p.questions} onAsk={onAsk} />;
  }
}

export function Suggestions({ questions, onAsk, label }: { questions: string[]; onAsk: (question: string) => void; label?: string }) {
  return (
    <ul className={css.suggestions} aria-label={label}>
      {questions.map((q) => (
        <li key={q}>
          <button type="button" onClick={() => onAsk(q)}>
            {q}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What to do now. The portal picks it, never the AI. */
function NextStep({ next, homes, onAdam, sent }: { next?: Next; homes: HomeSummary[]; onAdam?: () => void; sent?: boolean }) {
  const { routes, locale, say } = useWords();
  const k = knowledgeTexts(locale).ask;
  if (sent) return <p role="status">{k.sentQuestion}</p>;
  const link = (href: string, text: string, onClick?: () => void) => (
    <Link href={href} className="quiet" onClick={onClick}>
      {text}
    </Link>
  );
  const homeOf = (slug: string) => homes.find((h) => h.slug === slug);
  const adam = onAdam && (
    <button type="button" className="quiet" onClick={onAdam}>
      {k.next.adam}
    </button>
  );
  const step = (): ReactNode => {
    switch (next?.do) {
      case "calculator":
        return next.slug && homeOf(next.slug) ? link(`${routes.home(next.slug)}#ekonomi`, k.next.calculator) : link(routes.calculators, k.next.calculator);
      case "sale":
        return link(`${routes.calculators}#salja`, k.next.sale);
      case "home": {
        const home = homeOf(next.slug);
        if (!home) return null;
        const at = { association: "#foreningen", viewing: "#visning", money: "#ekonomi", house: "#huset" };
        return link(`${routes.home(next.slug)}${next.section ? at[next.section] : ""}`, next.section ? k.next[next.section] : k.next.home(home.address));
      }
      case "area":
        return link(routes.area(next.area), k.next.area(AREAS[next.area].name));
      case "compare":
        return link(routes.saved, k.next.compare, () => {
          const ids = next.slugs.flatMap((s) => homeOf(s)?.id ?? []);
          saved.set([...ids, ...saved.get().filter((x) => !ids.includes(x))]);
        });
      case "homes":
        return link(routes.homes, k.next.homes);
      default:
        return null;
    }
  };
  const first = step();
  return first || adam ? (
    <p className={css.next} aria-label={say.home.next}>
      {first}
      {adam}
    </p>
  ) : null;
}
