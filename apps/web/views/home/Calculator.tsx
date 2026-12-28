"use client";
import { useId, useState } from "react";
import { type Home, type LendingRules, monthlyCost } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./Calculator.module.css";

const digits = (s: string) => Number(s.replace(/\D/g, "")) || 0;

export function Calculator({ home, rules }: { home: Home; rules: LendingRules }) {
  const { say, format, locale } = useWords();
  const t = say.home.calculator;
  const grouped = (n: number) => (n ? format.number(n) : "");
  const id = useId();
  const [price, setPrice] = useState(home.price ?? 0);
  // Until the visitor sets it, the down payment follows the smallest the rules allow.
  const [down, setDown] = useState<number>();
  const [rate, setRate] = useState(3);
  const least = Math.ceil(price * (1 - rules.maxLoanToValue) - 1e-6);
  const payment = down ?? least;
  const cost = monthlyCost(
    { price, downPayment: payment, interestPercent: rate, monthlyFee: home.monthlyFee, extras: home.mandatoryExtras.map((e) => e.monthly), operatingCost: home.operatingCost },
    rules,
  );
  const parts = [
    [t.parts.interest, cost.interest],
    [t.parts.amortisation, cost.amortisation],
    [t.parts.fee, cost.fee],
    [t.parts.operating, cost.operating],
  ] as const;

  const money = (key: string, label: string, value: number, set: (n: number) => void, max: number, step: number, note?: string) => (
    <div className={css.field}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <div className={css.amount}>
        <input id={`${id}-${key}`} inputMode="numeric" value={grouped(value)} onChange={(e) => set(Math.min(99_999_999, digits(e.target.value)))} aria-describedby={note ? `${id}-${key}-note` : undefined} />
        <span aria-hidden="true">{locale === "sv" ? "kr" : "SEK"}</span>
      </div>
      {max > 0 && <input type="range" min={0} max={max} step={step} value={Math.min(value, max)} onChange={(e) => set(Number(e.target.value))} aria-label={label} aria-valuetext={format.money(value)} />}
      {note && (
        <p id={`${id}-${key}-note`} className="soft">
          {note}
        </p>
      )}
    </div>
  );

  return (
    <div className={css.calculator} data-light="night">
      <h3>{t.title}</h3>
      <div className={css.columns}>
        <div className={css.inputs}>
          {money("price", t.price, price, setPrice, home.price ? Math.round((home.price * 1.6) / 100_000) * 100_000 : 0, 10_000, home.price ? undefined : t.ownPrice)}
          {money("down", t.down, payment, setDown, price, 10_000)}
          <div className={css.field}>
            <label htmlFor={`${id}-rate`}>{t.interest}</label>
            <div className={css.amount}>
              <output htmlFor={`${id}-rate`}>{format.decimal(rate)}</output>
              <span aria-hidden="true">%</span>
            </div>
            <input id={`${id}-rate`} type="range" min={0} max={8} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} aria-valuetext={format.percent(rate / 100, 1)} />
          </div>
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
              <p>
                {t.loan(format.money(cost.loan), format.percent(cost.loanToValue))}. {cost.amortisationRate ? t.amortisation(format.percent(cost.amortisationRate)) : t.noAmortisation}
              </p>
              {!cost.withinLimit && (
                <p role="alert" className={css.warning}>
                  {t.tooLittle(format.money(cost.minimumDownPayment))}
                </p>
              )}
            </>
          )}
        </div>
      </div>
      <p className={css.basis}>
        {t.basis(format.date(new Date(`${rules.source.checkedAt}T12:00:00Z`)))}{" "}
        <a href={rules.source.url} target="_blank" rel="noopener noreferrer">
          {t.source}
        </a>
      </p>
    </div>
  );
}
