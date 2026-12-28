import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { themeCss } from "@ljuset/design";
import type { Portal } from "@ljuset/domain";
import { texts, type Locale } from "@ljuset/i18n";
import { fontCss } from "@/lib/font-css";
import { Words, useWords } from "@/lib/words";
import { AgentPage } from "@/views/AgentPage";
import { EntranceView } from "@/views/EntranceView";
import { HomesView } from "@/views/HomesView";
import { HomeView } from "@/views/HomeView";
import { Message } from "@/views/Message";
import { SavedView } from "@/views/SavedView";
import "@/app/globals.css";
import { parseHash } from "./hash";
import Link from "./link";

declare global {
  interface Window {
    PORTAL: Record<Locale, Portal>;
  }
}
const now = new Date().toISOString();
document.head.append(Object.assign(document.createElement("style"), { textContent: fontCss + themeCss() }));

function App() {
  const [hash, setHash] = useState(location.hash);
  const { locale, page } = parseHash(hash);
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <Words locale={locale}>
      <Pages portal={window.PORTAL[locale]} page={page} onHash={setHash} />
    </Words>
  );
}

function Pages({ portal, page, onHash }: { portal: Portal; page: string; onHash: (hash: string) => void }) {
  const { say, routes } = useWords();
  const places = useRef(new Map<string, number>());
  /** A click opens a page from the top; Back returns to where one was. */
  const clicked = useRef(false);
  const shown = useRef(page);

  useEffect(() => {
    history.scrollRestoration = "manual";
    const click = () => (clicked.current = true);
    const change = () => {
      places.current.set(shown.current, scrollY);
      startTransition(() => onHash(location.hash));
    };
    addEventListener("click", click, true);
    addEventListener("hashchange", change);
    return () => {
      removeEventListener("click", click, true);
      removeEventListener("hashchange", change);
    };
  }, [onHash]);

  useLayoutEffect(() => {
    if (shown.current === page && page !== "nyckeln") return;
    shown.current = page;
    if (page === "nyckeln") document.getElementById("nyckeln")?.scrollIntoView();
    else scrollTo(0, clicked.current ? 0 : (places.current.get(page) ?? 0));
    clicked.current = false;
  }, [page]);

  const home = portal.homes.findIndex((h) => h.slug === page);
  useEffect(() => {
    document.title = home >= 0 ? `${portal.homes[home]!.address}, ${say.brand}` : `${say.brand}, ${say.agent}`;
  }, [home, portal, say]);

  if (home >= 0) {
    return <HomeView key={page} home={portal.homes[home]!} next={portal.homes[(home + 1) % portal.homes.length]} agent={portal.agent} syncedAt={portal.syncedAt} now={now} />;
  }
  if (page === "start" || page === "nyckeln") return <EntranceView portal={portal} />;
  if (page === "bostader") return <HomesView portal={portal} />;
  if (page === "sparade") return <SavedView portal={portal} />;
  if (page === "adam") return <AgentPage portal={portal} />;
  return (
    <Message title={say.notFound.title} text={say.notFound.text}>
      <Link href={routes.homes} className="action">
        {say.notFound.action}
      </Link>
    </Message>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
