"use client";
import Link from "next/link";
import type { AgentView } from "@ljuset/domain";
import { chooseKind } from "@/lib/lead-kind";
import { useWords } from "@/lib/words";
import { AppearanceChoice } from "./Appearance";
import css from "./Footer.module.css";

export function Footer({ agent, syncedAt }: { agent?: AgentView; syncedAt?: string }) {
  const { say, format, routes, locale } = useWords();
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
          <Link href={routes.areas}>{say.nav.areas}</Link>
          <Link href={routes.guide}>{say.nav.guide}</Link>
          <Link href={routes.calculators}>{say.nav.calculators}</Link>
          <Link href={routes.ask}>{say.nav.ask}</Link>
          <Link href={routes.agent}>{say.nav.agent}</Link>
          <Link href={routes.saved}>{say.nav.saved}</Link>
          <Link href={routes.key} onClick={() => chooseKind("valuation")}>
            {say.nav.valuation}
          </Link>
          <Link href={routes.privacy}>{say.footer.privacy}</Link>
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
