"use client";
import { useEffect, useState } from "react";
import { saleOf, type SaleRules } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { sellingTexts } from "@ljuset/i18n/selling";
import { saleStart, saleStarted } from "@/lib/sale-start";
import { useWords } from "@/lib/words";
import { Amount, Percent } from "./Amount";
import { Basis } from "./BuyCalculator";
import css from "./Calculator.module.css";

const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);
const FIELDS = ["sold", "costs", "bought", "improvements", "contributions", "loan", "next"] as const;

/** What is left after a sale. Nothing here is kept: what someone earns on their home is their own business. */
export function SaleCalculator({ rules }: { rules: SaleRules }) {
  const { format, locale } = useWords();
  const k = knowledgeTexts(locale).sale;
  const [told, setTold] = useState<Record<(typeof FIELDS)[number], number> & { share: number }>(() => {
    const { bought = 0, improvements = 0, contributions = 0, loan = 0 } = saleStart();
    return { sold: 0, costs: 0, bought, improvements, contributions, loan, next: 0, share: 100 };
  });
  useEffect(saleStarted, []);
  const sale = saleOf({ ...told, share: told.share / 100, ...(told.next ? {} : { next: undefined }) }, rules);
  const ready = told.sold > 0 && told.bought > 0;
  const set = (key: keyof typeof told) => (v: number) => setTold((t) => ({ ...t, [key]: v }));
  const tax = sale.deferral?.taxNow ?? sale.tax;
  return (
    <div className={css.calculator} data-light="night">
      <h2 id="salja">{k.heading}</h2>
      <div className={css.columns}>
        <div className={css.inputs}>
          <Amount label={k.sold} value={told.sold} empty onChange={set("sold")} />
          <Amount label={k.bought} value={told.bought} empty onChange={set("bought")} />
          <Amount label={k.costs} value={told.costs} empty onChange={set("costs")} />
          <Amount label={k.improvements} value={told.improvements} empty onChange={set("improvements")} note={k.improvementsNote(format.money(rules.leastImprovement))} />
          <Amount label={sellingTexts(locale).book.contributions} value={told.contributions} empty onChange={set("contributions")} />
          <Amount label={k.loan} value={told.loan} empty onChange={set("loan")} />
          <Percent label={k.share} value={told.share} onChange={set("share")} max={100} slider={false} />
          <Amount label={k.next} value={told.next} empty onChange={set("next")} note={k.nextNote} />
        </div>
        <div className={css.result} aria-live="polite">
          {!ready ? (
            <p className="lead">{k.empty}</p>
          ) : (
            <>
              <p className="soft">{k.result}</p>
              <p className={css.total}>{format.money(sale.left)}</p>
              <dl className={css.parts}>
                <div>
                  <dt>{sale.gain < 0 ? k.loss : k.gain}</dt>
                  <dd>{format.money(Math.abs(sale.gain))}</dd>
                </div>
                <div>
                  <dt>{sale.deferral ? k.taxLater : k.tax}</dt>
                  <dd>{format.money(tax)}</dd>
                </div>
              </dl>
              {sale.deferral && <p>{k.waits(format.money(sale.deferral.gain))}</p>}
              {sale.deductibleLoss > 0 && <p>{k.deductible(format.money(sale.deductibleLoss))}</p>}
            </>
          )}
          <p className="soft">{k.text}</p>
        </div>
      </div>
      <Basis
        sources={[
          [k.sources.tax, rules.source],
          [k.sources.deferral, rules.deferralSource],
        ]}
      >
        {k.basis(format.percent(rules.tax), format.date(noon(rules.source.checkedAt)))}
      </Basis>
    </div>
  );
}
