import Link from "next/link";
import { format, sv } from "@ljuset/i18n";
import type { AgentView } from "@ljuset/domain";
import { routes } from "@/lib/routes";
import css from "./Footer.module.css";

export function Footer({ agent, syncedAt }: { agent?: AgentView; syncedAt?: string }) {
  return (
    <footer className={css.footer} data-light="night">
      <div className={css.top}>
        <Link href={routes.start} className={css.brand}>
          {sv.brand}
        </Link>
        <address>
          {agent && (
            <>
              {agent.name}
              <br />
            </>
          )}
          {sv.agentPage.office}
          <br />
          {agent?.phone && <a href={`tel:${agent.phone.replace(/[^\d+]/g, "")}`}>{agent.phone}</a>}
          <br />
          {agent?.email && <a href={`mailto:${agent.email}`}>{agent.email}</a>}
        </address>
        <nav aria-label="Sidfot">
          <Link href={routes.homes}>{sv.nav.homes}</Link>
          <Link href={routes.agent}>{sv.nav.agent}</Link>
          <Link href={routes.saved}>{sv.nav.saved}</Link>
          <Link href={routes.key}>{sv.nav.valuation}</Link>
        </nav>
      </div>
      <p className={css.fine}>
        {sv.footer.test} {syncedAt && `${sv.footer.synced(format.date(new Date(syncedAt)))}. `}
        {sv.footer.map}
      </p>
    </footer>
  );
}
