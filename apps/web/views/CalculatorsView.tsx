"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { OWN_PRICE as OWN, type Cards, type LendingRules, type SaleRules } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import { BuyCalculator } from "./know/BuyCalculator";
import { SaleCalculator } from "./know/SaleCalculator";
import css from "./know/Know.module.css";

export function CalculatorsView({ portal, lending, sale }: { portal: Cards; lending: LendingRules; sale: SaleRules }) {
  const { locale, routes } = useWords();
  const k = knowledgeTexts(locale);
  const id = useId();
  const [picked, setPicked] = useState(() => portal.homes.find((h) => h.price)?.id ?? OWN);
  const home = portal.homes.find((h) => h.id === picked);
  return (
    <>
      <Header here={base.calculators} />
      <main id="innehall" className={css.page}>
        <div className={css.head}>
          <h1>{k.buy.title}</h1>
          <p className="lead">{k.buy.text}</p>
        </div>
        <section className={css.calc} aria-label={k.buy.heading}>
          {portal.homes.length > 0 && (
            <div className={css.pick}>
              <label htmlFor={id}>{k.buy.home}</label>
              <select id={id} value={picked} onChange={(e) => setPicked(e.target.value)}>
                <option value={OWN}>{k.buy.ownNumbers}</option>
                {portal.homes.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.address}
                  </option>
                ))}
              </select>
            </div>
          )}
          <BuyCalculator key={picked} home={home} rules={lending} title={k.buy.heading} heading="h2" />
          <p>
            {k.buy.keep}{" "}
            <Link href={routes.saved} className="quiet">
              {k.buy.compare}
            </Link>
          </p>
        </section>
        <section className={css.calc} aria-labelledby="salja">
          <SaleCalculator rules={sale} />
        </section>
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
