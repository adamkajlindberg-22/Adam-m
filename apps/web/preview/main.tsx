import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { themeCss } from "@ljuset/design";
import { sv } from "@ljuset/i18n";
import { fontCss } from "@/lib/font-css";
import type { Portal } from "@ljuset/domain";
import { routes } from "@/lib/routes";
import { AgentPage } from "@/views/AgentPage";
import { EntranceView } from "@/views/EntranceView";
import { HomesView } from "@/views/HomesView";
import { HomeView } from "@/views/HomeView";
import { Message } from "@/views/Message";
import { SavedView } from "@/views/SavedView";
import "@/app/globals.css";
import Link from "./link";

declare global {
  interface Window {
    PORTAL: Portal;
  }
}
const portal = window.PORTAL;
const now = new Date().toISOString();
document.head.append(Object.assign(document.createElement("style"), { textContent: fontCss + themeCss() }));

const read = () => location.hash.slice(1) || "start";

function App() {
  const [page, setPage] = useState(read);
  const places = useRef(new Map<string, number>());
  /** A click opens a page from the top; Back returns to where one was. */
  const clicked = useRef(false);
  const shown = useRef(page);

  useEffect(() => {
    history.scrollRestoration = "manual";
    const click = () => (clicked.current = true);
    const change = () => {
      places.current.set(shown.current, scrollY);
      const next = read();
      startTransition(() => setPage(next));
    };
    addEventListener("click", click, true);
    addEventListener("hashchange", change);
    return () => {
      removeEventListener("click", click, true);
      removeEventListener("hashchange", change);
    };
  }, []);

  useLayoutEffect(() => {
    if (shown.current === page && page !== "nyckeln") return;
    shown.current = page;
    if (page === "nyckeln") document.getElementById("nyckeln")?.scrollIntoView();
    else scrollTo(0, clicked.current ? 0 : (places.current.get(page) ?? 0));
    clicked.current = false;
  }, [page]);

  const home = portal.homes.findIndex((h) => h.slug === page);
  useEffect(() => {
    document.title = home >= 0 ? `${portal.homes[home]!.address}, ${sv.brand}` : `${sv.brand}, ${sv.agent}`;
  }, [home]);

  if (home >= 0) {
    return <HomeView key={page} home={portal.homes[home]!} next={portal.homes[(home + 1) % portal.homes.length]} agent={portal.agent} syncedAt={portal.syncedAt} now={now} />;
  }
  if (page === "start" || page === "nyckeln") return <EntranceView portal={portal} />;
  if (page === "bostader") return <HomesView portal={portal} />;
  if (page === "sparade") return <SavedView portal={portal} />;
  if (page === "adam") return <AgentPage portal={portal} />;
  return (
    <Message title={sv.notFound.title} text={sv.notFound.text}>
      <Link href={routes.homes} className="action">
        {sv.notFound.action}
      </Link>
    </Message>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
