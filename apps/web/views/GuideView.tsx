"use client";
import Link from "next/link";
import { useId } from "react";
import type { AgentView } from "@ljuset/domain";
import type { Guide, StepId } from "@ljuset/domain/knowledge";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { chooseKind } from "@/lib/lead-kind";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import css from "./GuideView.module.css";
import { Switch, usePart } from "./know/Switch";
import page from "./know/Know.module.css";

const PARTS = ["kopa", "salja"] as const;
const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);

/** A purchase and a sale from the first sum to the day after, with a tool or a source at every step. */
export function GuideView({ guide, agent, syncedAt }: { guide: Guide; agent?: AgentView; syncedAt?: string }) {
  const { locale, format, routes } = useWords();
  const k = knowledgeTexts(locale);
  const w = k.guide;
  const id = useId();
  const [open, setOpen] = usePart(PARTS, "kopa");
  /** Where the portal can help at a step. */
  const tools: Partial<Record<StepId, string>> = {
    money: `${routes.calculators}#rad`,
    see: routes.homes,
    association: routes.homes,
    after: routes.saved,
    value: routes.key,
    tax: `${routes.calculators}#salja`,
    agree: `${routes.calculators}#byta`,
  };
  return (
    <>
      <Header here={base.guide} />
      <main id="innehall" className={page.page} data-close="">
        <div className={page.head}>
          <h1>{w.title}</h1>
          <p className="lead">{w.text}</p>
          <Switch label={w.title} parts={PARTS} names={w.which} open={open} onOpen={setOpen} controls={`${id}-open`} />
        </div>
        <div id={`${id}-open`}>
          <ol key={open} id={open} className={css.way} aria-label={w.which[open]}>
            {guide[open === "kopa" ? "buy" : "sell"].map(({ id: step, facts }, i) => (
              <li key={step}>
                <span className={css.number} aria-hidden="true">
                  {i + 1}
                </span>
                <div className={css.what}>
                  <h2>{w.steps[step].title}</h2>
                  <p>{w.steps[step].text}</p>
                  {tools[step] && w.steps[step].tool && (
                    <Link href={tools[step]} className="quiet" onClick={() => step === "value" && chooseKind("valuation")}>
                      {w.steps[step].tool}
                    </Link>
                  )}
                </div>
                {facts.length > 0 && (
                  <ul className={css.facts}>
                    {facts.map((f) => (
                      <li key={f.id}>
                        <h3>{f.title[locale]}</h3>
                        <p>{f.answer[locale]}</p>
                        <details>
                          <summary aria-label={`${w.more}: ${f.title[locale]}`}>{w.more}</summary>
                          <p>{f.detail[locale]}</p>
                          {f.source && (
                            <p className={css.source}>
                              {w.source}:{" "}
                              <a href={f.source.url} target="_blank" rel="noopener noreferrer">
                                {f.source.publisher}
                              </a>
                              , {w.read(format.date(noon(f.source.checkedAt)))}
                            </p>
                          )}
                        </details>
                      </li>
                    ))}
                    <li className={css.source}>{w.sources(new Intl.ListFormat(locale).format([...new Set(facts.flatMap((f) => f.source?.publisher ?? []))]), format.date(noon(facts.map((f) => f.source?.checkedAt ?? "9999-12-31").sort()[0]!)))}</li>
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
        <div className={css.end}>
          <h2>{w.ask.title}</h2>
          <p>{w.ask.text}</p>
          <p>
            <Link href={routes.ask} className="action">
              {w.ask.go}
            </Link>
            {agent?.phone && (
              <a href={`tel:${agent.phone.replace(/[^\d+]/g, "")}`} className="quiet">
                {w.ask.call(agent.phone)}
              </a>
            )}
          </p>
        </div>
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
    </>
  );
}
