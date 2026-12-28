"use client";
import Link from "next/link";
import type { AgentView } from "@ljuset/domain";
import { chooseKind } from "@/lib/lead-kind";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { useWords } from "@/lib/words";
import { AppearanceChoice } from "./Appearance";
import css from "./Footer.module.css";

export function Footer({ agent, syncedAt }: { agent?: AgentView; syncedAt?: string }) {
  const { say, format, routes, locale } = useWords();
  const know = knowledgeTexts(locale).nav;
  return (
    <footer className={css.footer} data-light="night">
      <div className={css.top}>
        <Link href={routes.start} className={css.brand}>
          {say.brand}
        </Link>
        <address>
          {agent && (
            <>
              {agent.name}
              <br />
            </>
          )}
          {say.agentPage.office}
          <br />
          {agent?.phone && <a href={`tel:${agent.phone.replace(/[^\d+]/g, "")}`}>{agent.phone}</a>}
          <br />
          {agent?.email && <a href={`mailto:${agent.email}`}>{agent.email}</a>}
        </address>
        <nav aria-label={say.nav.footer}>
          <Link href={routes.homes}>{say.nav.homes}</Link>
          <Link href={routes.areas}>{know.areas}</Link>
          <Link href={routes.calculators}>{know.calculators}</Link>
          <Link href={routes.ask}>{know.ask}</Link>
          <Link href={routes.agent}>{say.nav.agent}</Link>
          <Link href={routes.saved}>{say.nav.saved}</Link>
          <Link href={routes.key} onClick={() => chooseKind("valuation")}>
            {say.nav.valuation}
          </Link>
        </nav>
      </div>
      <AppearanceChoice />
      {process.env.NEXT_PUBLIC_PREVIEW && (
        <Link href={routes.studio} className={css.studio}>
          {say.footer.studio}
        </Link>
      )}
      <p className={css.fine}>
        {say.footer.test} {syncedAt && `${say.footer.synced(format.date(new Date(syncedAt)))}. `}
        {say.footer.map}
      </p>
    </footer>
  );
}
