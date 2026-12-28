"use client";
import { useId, useState } from "react";
import { changeHome, OWN_PRICE as OWN, type Cards, type LendingRules, type SaleRules } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { setNumbers, setPrice, useNumbers } from "@/lib/numbers-store";
import { useWords } from "@/lib/words";
import { Amount, Percent } from "./Amount";
import { Basis, Buyers, noon, Parts } from "./BuyCalculator";
import type { Told } from "./SaleCalculator";
import css from "./Calculator.module.css";
import page from "./Know.module.css";

interface Props {
  homes: Cards["homes"];
  selling: SaleRules;
  lending: LendingRules;
  /** The same sale as in the sale calculator, so that nothing has to be typed twice. */
  told: Told;
  onTold(next: Partial<Told>): void;
}
/** Both sides of a move in one picture: what the sale leaves, and what the next home will cost in a month. */
export function ChangeCalculator({ homes, selling, lending, told, onTold }: Props) {
  const { say, format, locale } = useWords();
  const k = knowledgeTexts(locale);
  const w = k.change;
  const id = useId();
  const n = useNumbers();
  const [picked, setPicked] = useState(OWN);
  const [savings, setSavings] = useState(0);
  const [today, setToday] = useState(0);
  const [defer, setDefer] = useState(false);
  const home = homes.find((h) => h.id === picked);
  const price = n.prices[home?.id ?? OWN] ?? home?.price ?? 0;
  const interest = n.interest ?? lending.usual.interest;
  const c = changeHome(
    {
      sale: { ...told, share: told.share / 100 },
      price,
      savings,
      defer,
      interestPercent: interest,
      monthlyFee: home ? home.monthlyFee : n.fee,
      extras: home?.mandatoryExtras.map((e) => e.monthly),
      operatingCost: home ? home.operatingCost : n.operating,
      buyers: n.buyers,
    },
    selling,
    lending,
  );
  const ready = told.sold > 0 && told.bought > 0 && price > 0;
  const more = c.cost.total - today;
  return (
    <div className={css.calculator} data-light="night">
      <h2>{w.heading}</h2>
      <div className={css.columns}>
        <div className={css.inputs}>
          <h3>{w.old}</h3>
          <div className={css.pair} data-two="">
            <Amount label={k.sale.sold} value={told.sold} empty onChange={(sold) => onTold({ sold })} />
            <Amount label={k.sale.bought} value={told.bought} empty onChange={(bought) => onTold({ bought })} />
            <Amount label={k.sale.loan} value={told.loan} empty onChange={(loan) => onTold({ loan })} />
            <Amount label={w.today} value={today} empty onChange={setToday} />
          </div>
          <Amount label={k.sale.costs} value={told.costs} empty onChange={(costs) => onTold({ costs })} />
          <Amount label={k.sale.improvements} value={told.improvements} empty onChange={(improvements) => onTold({ improvements })} note={k.sale.improvementsNote(format.money(selling.leastImprovement))} />
          <h3>{w.next}</h3>
          <div className={page.pick}>
            <label htmlFor={id}>{k.buy.home}</label>
            <select id={id} value={picked} onChange={(e) => setPicked(e.target.value)}>
              <option value={OWN}>{w.other}</option>
              {homes
                .filter((h) => h.status !== "sold")
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.address}
                  </option>
                ))}
            </select>
          </div>
          <Amount label={say.home.calculator.price} value={price} empty onChange={(v) => setPrice(home?.id ?? OWN, v)} note={home && !home.price ? say.home.calculator.ownPrice : undefined} />
          {!home && (
            <div className={css.pair}>
              <Amount label={k.buy.fee} value={n.fee ?? 0} empty onChange={(fee) => setNumbers({ fee })} />
              <Amount label={k.buy.operating} value={n.operating ?? 0} empty onChange={(operating) => setNumbers({ operating })} />
            </div>
          )}
          <Amount label={w.savings} value={savings} empty onChange={setSavings} />
          <Percent label={say.home.calculator.interest} value={interest} onChange={(v) => setNumbers({ interest: v })} max={8} />
          <Buyers />
          <label className={css.tick}>
            <input type="checkbox" checked={defer} onChange={(e) => setDefer(e.target.checked)} />
            <span>{w.defer}</span>
          </label>
        </div>
        <div className={css.result} aria-live="polite">
          {!ready ? (
            <p className="lead">{w.empty}</p>
          ) : (
            <>
              <p className="soft">{w.result}</p>
              <p className={css.total}>{format.money(c.cost.total)}</p>
              {today > 0 && <p>{Math.abs(more) < 1 ? w.same : (more > 0 ? w.more : w.less)(format.money(Math.abs(more)))}</p>}
              <Parts cost={c.cost} />
              <dl className={css.parts} data-steps="">
                {(
                  [
                    [w.left, c.sale.left],
                    [defer && c.sale.deferral ? k.sale.taxLater : k.sale.tax, c.sale.deferral?.taxNow ?? c.sale.tax],
                    [say.home.calculator.down, c.down],
                    [w.loan, c.cost.loan],
                    ...(c.over >= 1 ? [[w.over, c.over]] : []),
                  ] as [string, number][]
                ).map(([label, v]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{format.money(v)}</dd>
                  </div>
                ))}
              </dl>
              {defer && <p className="soft">{c.sale.deferral ? k.sale.waits(format.money(c.sale.deferral.gain)) : w.noDeferral}</p>}
              {c.short >= 1 && (
                <p role="alert" className={css.warning}>
                  {w.short(format.money(c.short), format.percent(lending.maxLoanToValue))}
                </p>
              )}
            </>
          )}
          <p className="soft">{k.sale.text}</p>
        </div>
      </div>
      <Basis
        sources={[
          [k.sale.sources.tax, selling.source],
          [k.sale.sources.deferral, selling.deferralSource],
          [k.buy.sources.rules, lending.source],
          [w.deed, lending.deed.source],
        ]}
      >
        {w.basis(format.percent(lending.deed.share, 1), format.date(noon(selling.source.checkedAt)))}
      </Basis>
    </div>
  );
}
