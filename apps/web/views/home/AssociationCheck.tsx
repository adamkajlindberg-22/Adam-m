"use client";
import { useMemo } from "react";
import { reviewAssociation, rateOn, type Home, type Rate } from "@ljuset/domain";
import { boardQuestions, speech } from "@ljuset/concierge/words";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Long } from "@/components/Long";
import { useWords } from "@/lib/words";
import css from "../know/Know.module.css";

/** The newest annual report that this reader may open and that the portal has been able to read. */
export const reportOf = (home: Home) => home.documents.filter((d) => d.report).sort((a, b) => b.report!.year - a.report!.year)[0];

/** The association's own figures, in plain words. The portal explains and never gives a grade. */
export function AssociationCheck({ home, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const { locale, format } = useWords();
  const t = knowledgeTexts(locale).association;
  const words = useMemo(() => speech(locale), [locale]);
  const document = reportOf(home);
  if (!document) return null;
  const review = reviewAssociation(home, document.report!, today);
  const { latest, report } = review;
  const guide = (key: string) => rateOn(key, today, rates).value;
  const [low, high, veryHigh] = ["debt-per-m2-low-max", "debt-per-m2-high-min", "debt-per-m2-very-high-min"].map(guide) as [number, number, number];
  const debt = latest.debtPerOwnedArea ?? latest.debtPerArea;
  const band = debt === undefined ? undefined : debt >= veryHigh ? t.band.veryHigh : debt >= high ? t.band.high : debt < low ? t.band.low : t.band.middle;
  const { feeTrend: trend } = review;
  const energy = latest.energyPerArea;
  const shown = (["feePerArea", "debtPerOwnedArea", "debtPerArea", "savingPerArea", "interestSensitivity", "energyPerArea"] as const).filter((k) => report.years.some((y) => y[k] !== undefined));
  const names = { feePerArea: t.fee, debtPerOwnedArea: t.debtOwned, debtPerArea: t.debt, savingPerArea: t.saving, interestSensitivity: t.sensitivity, energyPerArea: t.energy };
  const link = `${document.url}#page=${report.page}`;
  const questions = boardQuestions(review, words);
  return (
    <div className={css.check} id="foreningskollen" aria-labelledby="foreningskollen-rubrik" role="group">
      <header>
        <h3 id="foreningskollen-rubrik">{t.title}</h3>
        <p className="lead">{t.text(latest.year)}</p>
      </header>
      <dl className={css.key}>
        {debt !== undefined && (
          <div>
            <dt>{latest.debtPerOwnedArea !== undefined ? t.debtOwned : t.debt}</dt>
            <dd className={css.sum}>{format.money(debt)}</dd>
            <dd>
              {band}. {t.bandNote(format.money(low), format.money(high))}
            </dd>
            {review.shareOfDebt !== undefined && <dd className="soft">{t.shareOfDebt(format.money(Math.round(review.shareOfDebt / 1000) * 1000))}</dd>}
            {review.priceWithDebtPerArea !== undefined && <dd className="soft">{t.withDebt(format.money(review.priceWithDebtPerArea))}</dd>}
          </div>
        )}
        {latest.feePerArea !== undefined && (
          <div>
            <dt>{t.fee}</dt>
            <dd className={css.sum}>{format.money(latest.feePerArea)}</dd>
            {trend && <dd>{Math.abs(trend.share) < 0.005 ? t.still(trend.from, trend.to) : t.trend(format.percent(Math.abs(trend.share)), trend.from, trend.to, trend.share > 0)}</dd>}
          </div>
        )}
        {latest.interestSensitivity !== undefined && (
          <div>
            <dt>{t.sensitivity}</dt>
            <dd className={css.sum}>{format.percent(latest.interestSensitivity / 100, 1)}</dd>
            <dd>
              {t.sensitivityOf(format.percent(latest.interestSensitivity / 100, 1))}. {review.feeRise !== undefined && t.sensitivityHere(format.money(review.feeRise))}
            </dd>
          </div>
        )}
        {latest.savingPerArea !== undefined && (
          <div>
            <dt>{t.saving}</dt>
            <dd className={css.sum}>{format.money(latest.savingPerArea)}</dd>
            <dd>{t.savingNote(format.money(guide("saving-per-m2-good-min")), format.money(guide("saving-per-m2-good-max")))}</dd>
          </div>
        )}
        {energy !== undefined && debt === undefined && (
          <div>
            <dt>{t.energy}</dt>
            <dd className={css.sum}>{format.money(energy)}</dd>
          </div>
        )}
      </dl>
      <div className={css.board}>
        <h3>{t.ask}</h3>
        <Long kind="list" chars={questions.map((q) => q.ask + q.why).join("").length} rest={t.allQuestions(questions.length)}>
          <ol>
            {questions.map((q) => (
              <li key={q.ask}>
                <p>{q.ask}</p>
                <p>{q.why}</p>
              </li>
            ))}
          </ol>
        </Long>
      </div>
      {report.years.length > 1 && (
        <div className={css.years}>
          <details>
            <summary>{t.years}</summary>
            <div className={css.scroll} tabIndex={0} role="region" aria-label={t.years}>
              <table className={css.table}>
                <thead>
                  <tr>
                    <th scope="col">{t.year}</th>
                    {report.years.map((y) => (
                      <th key={y.year} scope="col" data-number="">
                        {y.year}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((k) => (
                    <tr key={k}>
                      <th scope="row">{names[k]}</th>
                      {report.years.map((y) => (
                        <td key={y.year} data-number="">
                          {y[k] === undefined ? "" : k === "interestSensitivity" ? format.percent(y[k] / 100, 1) : format.money(y[k])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
      <p className={css.origin}>
        <a href={link} target="_blank" rel="noopener noreferrer">
          {t.from(report.page)}
        </a>
        . {t.own} {report.scanned && t.scanned}
      </p>
    </div>
  );
}
