"use client";
import { useId } from "react";
import { costOfHome, OWN_PRICE as OWN, pageOf, type Counted, type LendingRules, type MonthlyCost, type RateSource } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { setNumbers, setPrice, useNumbers } from "@/lib/numbers-store";
import { useWords } from "@/lib/words";
import { Amount, Percent } from "./Amount";
import css from "./Calculator.module.css";

export const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);

/** The dates and the pages that the calculation leans on. */
export function Basis({ children, sources }: { children: string; sources: [string, RateSource][] }) {
  const { locale } = useWords();
  const k = knowledgeTexts(locale);
  return (
    <div className={css.basis}>
      <p>{children}</p>
      <ul aria-label={k.source.title}>
        {sources.map(([label, s]) => (
          <li key={label}>
            {label}:{" "}
            <a href={pageOf(s)} target="_blank" rel="noopener noreferrer">
              {s.publisher}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the month is made of, as a line and as a list. */
export function Parts({ cost }: { cost: MonthlyCost }) {
  const { say, format } = useWords();
  const t = say.home.calculator.parts;
  const parts = [
    [t.interest, cost.interest],
    [t.amortisation, cost.amortisation],
    [t.fee, cost.fee],
    [t.operating, cost.operating],
  ] as const;
  return (
    <>
      <div className={css.bar} aria-hidden="true">
        {parts.map(([label, v]) => (v > 0 ? <i key={label} style={{ flexGrow: v }} /> : null))}
      </div>
      <dl className={css.parts}>
        {parts.map(([label, v]) =>
          v > 0 || label === t.amortisation ? (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{format.money(v)}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </>
  );
}

/** One or two who borrow. Kept with the other figures, so every calculator counts the same. */
export function Buyers() {
  const { locale } = useWords();
  const k = knowledgeTexts(locale).buy;
  const id = useId();
  const buyers = useNumbers().buyers ?? 1;
  return (
    <fieldset className={css.choice}>
      <legend>{k.buyers}</legend>
      {([1, 2] as const).map((b) => (
        <label key={b}>
          <input type="radio" name={`${id}-buyers`} checked={buyers === b} onChange={() => setNumbers({ buyers: b })} />
          {k.buyer[b]}
        </label>
      ))}
    </fieldset>
  );
}

export function BuyCalculator({ home, rules, title, heading: Heading = "h3" }: { home?: Counted; rules: LendingRules; title: string; heading?: "h2" | "h3" }) {
  const { say, format, locale } = useWords();
  const t = say.home.calculator;
  const k = knowledgeTexts(locale).buy;
  const n = useNumbers();
  const { price, interest, down, cost } = costOfHome(home, n, rules);
  const buyers = n.buyers ?? 1;
  const month = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(noon(`${rules.usual.month}-15`));

  return (
    <div className={css.calculator} data-light="night">
      <Heading>{title}</Heading>
      <div className={css.columns}>
        <div className={css.inputs}>
          <Amount label={t.price} value={price} empty onChange={(v) => setPrice(home?.id ?? OWN, v)} max={home?.price ? Math.round((home.price * 1.6) / 100_000) * 100_000 : 0} note={home && !home.price ? t.ownPrice : undefined} />
          <Amount label={t.down} value={down} empty={!price} onChange={(v) => setNumbers({ down: v })} max={price} />
          <Percent label={t.interest} value={interest} onChange={(v) => setNumbers({ interest: v })} max={8} note={k.usual(format.percent(rules.usual.interest / 100, 2), month)} />
          {!home && (
            <div className={css.pair}>
              <Amount label={k.fee} value={n.fee ?? 0} empty onChange={(fee) => setNumbers({ fee })} />
              <Amount label={k.operating} value={n.operating ?? 0} empty onChange={(operating) => setNumbers({ operating })} />
            </div>
          )}
          <Buyers />
        </div>
        <div className={css.result} aria-live="polite">
          {price === 0 ? (
            <p className="lead">{t.empty}</p>
          ) : (
            <>
              <p className="soft">{t.result}</p>
              <p className={css.total}>{format.money(cost.total)}</p>
              <Parts cost={cost} />
              {cost.relief >= 1 && <p>{(buyers === 2 ? k.relief : k.reliefOne)(format.money(cost.total - cost.relief))}</p>}
              <p className="soft">
                {t.loan(format.money(cost.loan), format.percent(cost.loanToValue))}. {cost.amortisationRate ? t.amortisation(format.percent(cost.amortisationRate)) : k.free(format.percent(rules.amortisation.at(-1)!.above))}
                {!home && !n.fee && !n.operating && ` ${k.noFee}`}
                {home && home.operatingCost === undefined && ` ${k.noOperating}`}
              </p>
              {cost.loan > 0 && (
                <p className="soft">
                  {k.rise(
                    format.percent((interest + 1) / 100, 2),
                    format.money(costOfHome(home, { ...n, down, interest: interest + 1 }, rules).cost.total),
                    format.percent((interest + 3) / 100, 2),
                    format.money(costOfHome(home, { ...n, down, interest: interest + 3 }, rules).cost.total),
                  )}
                </p>
              )}
              {!cost.withinLimit && (
                <p role="alert" className={css.warning}>
                  {k.limit(format.percent(rules.maxLoanToValue), format.money(cost.minimumDownPayment))}
                </p>
              )}
            </>
          )}
        </div>
      </div>
      <Basis
        sources={[
          [k.sources.rules, rules.source],
          [k.sources.relief, rules.reliefSource],
          [k.sources.rate, rules.usual.source],
        ]}
      >
        {k.basis(format.date(noon(rules.from ?? rules.source.checkedAt)), format.date(noon(rules.source.checkedAt)))}
      </Basis>
    </div>
  );
}
