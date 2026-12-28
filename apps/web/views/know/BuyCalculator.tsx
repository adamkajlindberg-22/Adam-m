"use client";
import { useId } from "react";
import { monthlyCost, pageOf, type HomeSummary, type LendingRules, type RateSource } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { setNumbers, setPrice, useNumbers, type Numbers } from "@/lib/numbers-store";
import { useWords } from "@/lib/words";
import { Amount, Percent } from "./Amount";
import css from "./Calculator.module.css";

export type Counted = Pick<HomeSummary, "id" | "price" | "monthlyFee" | "mandatoryExtras" | "operatingCost">;
const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);
export const OWN = "own";

/** What a home costs with the visitor's own figures. Every page that shows a monthly cost asks here, so they never differ. */
export function costOfHome(home: Counted | undefined, n: Numbers, rules: LendingRules) {
  const price = n.prices[home?.id ?? OWN] ?? home?.price ?? 0;
  const least = Math.ceil(price * (1 - rules.maxLoanToValue) - 1e-6);
  const interest = n.interest ?? rules.usual.interest;
  const down = Math.min(n.down ?? least, price);
  const cost = monthlyCost(
    {
      price,
      downPayment: down,
      interestPercent: interest,
      monthlyFee: home ? home.monthlyFee : n.fee,
      extras: home?.mandatoryExtras.map((e) => e.monthly),
      operatingCost: home ? home.operatingCost : n.operating,
      buyers: n.buyers ?? 1,
    },
    rules,
  );
  return { price, interest, down, cost };
}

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

export function BuyCalculator({ home, rules, title, heading: Heading = "h3" }: { home?: Counted; rules: LendingRules; title: string; heading?: "h2" | "h3" }) {
  const { say, format, locale } = useWords();
  const t = say.home.calculator;
  const k = knowledgeTexts(locale).buy;
  const id = useId();
  const n = useNumbers();
  const { price, interest, down, cost } = costOfHome(home, n, rules);
  const buyers = n.buyers ?? 1;
  const month = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(noon(`${rules.usual.month}-15`));
  const parts = [
    [t.parts.interest, cost.interest],
    [t.parts.amortisation, cost.amortisation],
    [t.parts.fee, cost.fee],
    [t.parts.operating, cost.operating],
  ] as const;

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
          <fieldset className={css.choice}>
            <legend>{k.buyers}</legend>
            {([1, 2] as const).map((b) => (
              <label key={b}>
                <input type="radio" name={`${id}-buyers`} checked={buyers === b} onChange={() => setNumbers({ buyers: b })} />
                {k.buyer[b]}
              </label>
            ))}
          </fieldset>
        </div>
        <div className={css.result} aria-live="polite">
          {price === 0 ? (
            <p className="lead">{t.empty}</p>
          ) : (
            <>
              <p className="soft">{t.result}</p>
              <p className={css.total}>{format.money(cost.total)}</p>
              <div className={css.bar} aria-hidden="true">
                {parts.map(([label, v]) => (v > 0 ? <i key={label} style={{ flexGrow: v }} /> : null))}
              </div>
              <dl className={css.parts}>
                {parts.map(([label, v]) =>
                  v > 0 || label === t.parts.amortisation ? (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{format.money(v)}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
              {cost.relief >= 1 && <p>{(buyers === 2 ? k.relief : k.reliefOne)(format.money(cost.total - cost.relief))}</p>}
              <p className="soft">
                {t.loan(format.money(cost.loan), format.percent(cost.loanToValue))}. {cost.amortisationRate ? t.amortisation(format.percent(cost.amortisationRate)) : k.free(format.percent(rules.amortisation.at(-1)!.above))}
                {!home && !n.fee && !n.operating && ` ${k.noFee}`}
                {home && home.operatingCost === undefined && ` ${k.noOperating}`}
              </p>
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
