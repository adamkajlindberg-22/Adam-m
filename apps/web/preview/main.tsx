import { lazy, startTransition, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { themeCss } from "@ljuset/design";
import { cardsOf, type Portal } from "@ljuset/domain";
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
import { isStudio, parseHash } from "./hash";
import Link from "./link";
import type { Shown } from "./parts";
import { database, isOwner, type Db } from "./store";

const StudioDoor = lazy(() => import("./StudioDoor"));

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
  const [db, setDb] = useState<Db | null>();
  const [portals, setPortals] = useState(window.PORTAL);
  useEffect(() => void database().then(setDb), []);
  /** The page opens with the homes as they were when the link was made, and then takes in what Adam has changed. */
  useEffect(() => {
    if (!db) return;
    isOwner(db).then((yes) => yes && (document.documentElement.dataset.owner = ""), () => {});
    const stops = (["sv", "en"] as const).map((l) =>
      db.doc(`shown/${l}`).onSnapshot(
        (s) => {
          const shown = s.data() as Shown | undefined;
          if (shown) startTransition(() => setPortals((p) => ({ ...p, [l]: shown.portal })));
        },
        () => {},
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [db]);
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <Words locale={locale}>
      <Pages portal={portals[locale]} db={db} page={page} onHash={setHash} />
    </Words>
  );
}

function Pages({ portal, db, page, onHash }: { portal: Portal; db: Db | null | undefined; page: string; onHash: (hash: string) => void }) {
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
    // The Studio moves within itself.
    if (isStudio(page) && page !== "studio") return;
    if (page === "nyckeln") document.getElementById("nyckeln")?.scrollIntoView();
    else scrollTo(0, clicked.current ? 0 : (places.current.get(page) ?? 0));
    clicked.current = false;
  }, [page]);

  const cards = useMemo(() => cardsOf(portal), [portal]);
  const home = portal.homes.findIndex((h) => h.slug === page);
  useEffect(() => {
    document.title = home >= 0 ? `${portal.homes[home]!.address}, ${say.brand}` : `${say.brand}, ${say.agent}`;
  }, [home, portal, say]);

  if (isStudio(page)) {
    return (
      <Suspense>
        <StudioDoor db={db} page={page} />
      </Suspense>
    );
  }
  if (home >= 0) {
    return <HomeView key={page} home={portal.homes[home]!} next={portal.homes[(home + 1) % portal.homes.length]} agent={portal.agent} syncedAt={portal.syncedAt} now={now} />;
  }
  if (page === "start" || page === "nyckeln") return <EntranceView portal={cards} />;
  if (page === "bostader") return <HomesView portal={cards} />;
  if (page === "sparade") return <SavedView portal={cards} />;
  if (page === "adam") return <AgentPage portal={cards} />;
  return (
    <Message title={say.notFound.title} text={say.notFound.text}>
      <Link href={routes.homes} className="action">
        {say.notFound.action}
      </Link>
    </Message>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
