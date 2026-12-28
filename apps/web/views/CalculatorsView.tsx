"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { OWN_PRICE as OWN, type Cards, type LendingRules, type SaleRules } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import { AffordCalculator } from "./know/AffordCalculator";
import { BuyCalculator } from "./know/BuyCalculator";
import { ChangeCalculator } from "./know/ChangeCalculator";
import { SaleCalculator, useTold } from "./know/SaleCalculator";
import { Switch, usePart } from "./know/Switch";
import css from "./know/Know.module.css";

const ALL = ["kop", "rad", "salja", "byta"] as const;
export function CalculatorsView({ portal, lending, sale }: { portal: Cards; lending: LendingRules; sale: SaleRules }) {
  const { locale, routes } = useWords();
  const k = knowledgeTexts(locale);
  const id = useId();
  const [open, setOpen] = usePart(ALL, "kop");
  const [picked, setPicked] = useState(() => portal.homes.find((h) => h.price)?.id ?? OWN);
  const home = portal.homes.find((h) => h.id === picked);
  const [told, onTold] = useTold();
  return (
    <>
      <Header here={base.calculators} />
      <main id="innehall" className={css.page} data-close="">
        <div className={css.head}>
          <h1>{k.buy.title}</h1>
          <p className="lead">{k.buy.text}</p>
          <Switch label={k.buy.title} parts={ALL} names={k.buy.which} open={open} onOpen={setOpen} controls={`${id}-open`} />
        </div>
        <div id={`${id}-open`}>
          <section key={open} id={open} className={css.calc} aria-label={k.buy.which[open]}>
            {open === "kop" && (
              <>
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
              </>
            )}
            {open === "rad" && <AffordCalculator homes={portal.homes} rules={lending} />}
            {open === "salja" && <SaleCalculator rules={sale} told={told} onTold={onTold} />}
            {open === "byta" && <ChangeCalculator homes={portal.homes} selling={sale} lending={lending} told={told} onTold={onTold} />}
          </section>
        </div>
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
