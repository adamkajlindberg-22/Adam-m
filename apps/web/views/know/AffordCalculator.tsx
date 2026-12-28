"use client";
import Link from "next/link";
import { affordable, costOfHome, type Cards, type LendingRules } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { setNumbers, useNumbers } from "@/lib/numbers-store";
import { useWords } from "@/lib/words";
import { Amount, Percent } from "./Amount";
import { Basis, Buyers, noon, Parts } from "./BuyCalculator";
import css from "./Calculator.module.css";

/** From what one has and wants to pay to the dearest home, and which of Adam's homes that reaches. */
export function AffordCalculator({ homes, rules }: { homes: Cards["homes"]; rules: LendingRules }) {
  const { say, format, locale, routes } = useWords();
  const k = knowledgeTexts(locale);
  const w = k.afford;
  const n = useNumbers();
  const cash = n.down ?? 0;
  const month = n.month ?? 0;
  const interest = n.interest ?? rules.usual.interest;
  const a = affordable({ cash, month, interestPercent: interest, monthlyFee: n.fee, operatingCost: n.operating, buyers: n.buyers }, rules);
  const ready = cash > 0 && month > 0;
  const priced = homes.filter((h) => (n.prices[h.id] ?? h.price) && h.status !== "sold").map((h) => ({ home: h, ...costOfHome(h, { ...n, down: cash }, rules) }));
  const unpriced = homes.some((h) => !(n.prices[h.id] ?? h.price) && h.status !== "sold");
  return (
    <div className={css.calculator} data-light="night">
      <h2>{w.heading}</h2>
      <div className={css.columns}>
        <div className={css.inputs}>
          <Amount label={w.cash} value={cash} empty onChange={(down) => setNumbers({ down })} />
          <Amount label={w.month} value={month} empty onChange={(v) => setNumbers({ month: v })} note={w.monthNote} />
          <div className={css.pair}>
            <Amount label={k.buy.fee} value={n.fee ?? 0} empty onChange={(fee) => setNumbers({ fee })} />
            <Amount label={k.buy.operating} value={n.operating ?? 0} empty onChange={(operating) => setNumbers({ operating })} />
          </div>
          <Percent label={say.home.calculator.interest} value={interest} onChange={(v) => setNumbers({ interest: v })} max={8} />
          <Buyers />
        </div>
        <div className={css.result} aria-live="polite">
          {!ready ? (
            <p className="lead">{w.empty}</p>
          ) : a.price === 0 ? (
            <p className="lead">{w.nothing}</p>
          ) : (
            <>
              <p className="soft">{w.result}</p>
              <p className={css.total}>{format.money(a.price)}</p>
              <p>{a.byCash < a.byMonth ? w.cashStops(format.money(a.byMonth)) : w.monthStops(format.money(a.byCash))}</p>
              <Parts cost={a.cost} />
              <p className="soft">
                {say.home.calculator.loan(format.money(a.cost.loan), format.percent(a.cost.loanToValue))}. {!n.fee && w.noFee}
              </p>
            </>
          )}
        </div>
      </div>
      {ready && priced.length > 0 && (
        <div className={css.homes}>
          <h3>{w.homes}</h3>
          <ul>
            {priced.map(({ home, price, cost }) => (
              <li key={home.id}>
                <Link href={routes.home(home.slug)}>
                  <strong>{home.address}</strong>
                  <span>
                    {format.money(price)}, {format.perMonth(cost.total)}
                  </span>
                  <span className="soft">{!cost.withinLimit ? w.moreCash(format.money(cost.minimumDownPayment - cash)) : cost.total > month ? w.over(format.money(cost.total - month)) : w.fits}</span>
                </Link>
              </li>
            ))}
          </ul>
          {unpriced && <p className="soft">{w.unpriced}</p>}
        </div>
      )}
      <Basis
        sources={[
          [k.buy.sources.rules, rules.source],
          [k.buy.sources.rate, rules.usual.source],
        ]}
      >
        {`${w.basis} ${k.buy.basis(format.date(noon(rules.from ?? rules.source.checkedAt)), format.date(noon(rules.source.checkedAt)))}`}
      </Basis>
    </div>
  );
}
