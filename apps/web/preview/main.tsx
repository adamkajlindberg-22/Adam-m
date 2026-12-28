import { lazy, startTransition, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { themeCss } from "@ljuset/design";
import { cardsOf, saleRulesOn, testLeadGateway, type Portal } from "@ljuset/domain";
import { texts, type Locale } from "@ljuset/i18n";
import { fontCss } from "@/lib/font-css";
import { AccountView } from "@/client/AccountView";
import { ClientError, type ClientGateway } from "@/client/gateway";
import { KeyView, type KeyPage } from "@/client/KeyView";
import { Me, useMe } from "@/client/me";
import { PrivacyView } from "@/views/PrivacyView";
import { RoomView } from "@/client/RoomView";
import { BookView } from "@/client/selling/BookView";
import { SaleView } from "@/client/selling/SaleView";
import { SignInView } from "@/client/SignInView";
import { Words, useWords } from "@/lib/words";
import { AgentPage } from "@/views/AgentPage";
import { EntranceView } from "@/views/EntranceView";
import { HomesView } from "@/views/HomesView";
import { HomeView } from "@/views/HomeView";
import { Message } from "@/views/Message";
import { AREAS } from "@/lib/areas";
import { tipFrom } from "@/lib/tip";
import "@/app/globals.css";
import { Fetched } from "./Fetched";
import { hashOf, isStudio, parseHash } from "./hash";
import Link from "./link";
import { LinkPeople } from "./people";
import { Strip } from "./Strip";
import css from "./Strip.module.css";
import type { Shown } from "./parts";
import { database, isOwner, type Db } from "./store";

const StudioDoor = lazy(() => import("./StudioDoor"));
const Know = lazy(() => import("./Know"));
const Guide = lazy(() => import("./Guide"));
/** Carries the figures for every municipality, so it is fetched when it is opened. */
const Presented = lazy(() => import("./Presented"));
const knows = (page: string) => ["fraga", "kalkyler", "sparade", "omraden"].includes(page) || Object.hasOwn(AREAS, page);

declare global {
  interface Window {
    PORTAL: Record<Locale, Portal>;
  }
}
/** The pages that belong to whoever is signed in. */
const MINE = new Set(["mitt-rum", "konto", "presentation", "forsaljning", "vardeboken"]);
const now = new Date().toISOString();
const shut = () => Promise.reject(new ClientError("closed"));
/** Someone Adam has shared the link with. They see what a visitor sees, and can leave nothing behind. */
const guestGateway: ClientGateway = {
  who: () => "none",
  subscribe: () => () => {},
  me: async () => undefined,
  sendForm: async (lead) => ((await testLeadGateway.submit(lead)).status === "delivered" ? "delivered" : "not-sent"),
  askForLink: async () => "sent",
  useKey: async () => ({ status: "unknown" }),
  send: shut,
  addPicture: shut,
  addReceipt: shut,
  tipUrl: () => "",
  save: shut,
  exportAll: shut,
  leave: shut,
  removeAll: shut,
  file: () => "",
  askState: async () => "off",
  ask: shut,
  go: (href) => void (location.hash = hashOf(href)),
};
document.head.append(Object.assign(document.createElement("style"), { textContent: fontCss + themeCss() }));

function App() {
  const [hash, setHash] = useState(location.hash);
  const { locale, page, section } = parseHash(hash);
  const [db, setDb] = useState<Db | null>();
  const [portals, setPortals] = useState(window.PORTAL);
  const [people, setPeople] = useState<LinkPeople>();
  /** True until it is clear whether the owner is looking, so that a key is not turned away while the link asks. */
  const [asking, setAsking] = useState(true);
  useEffect(() => void database().then((found) => (setDb(found), found || setAsking(false))), []);
  /** The page opens with the homes as they were when the link was made, and then takes in what Adam has changed. */
  useEffect(() => {
    if (!db) return;
    isOwner(db).then(
      async (yes) => {
        if (!yes) return setAsking(false);
        const mine = new LinkPeople(db);
        await mine.load();
        document.documentElement.dataset.owner = "";
        startTransition(() => setPeople(mine));
      },
      () => setAsking(false),
    );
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
      {people ? (
        <Owned people={people} page={page} section={section} onHash={setHash} />
      ) : (
        <Me gateway={guestGateway}>
          <Fetched>
            <Pages portal={portals[locale]} db={db} asking={asking} page={page} section={section} onHash={setHash} />
          </Fetched>
        </Me>
      )}
    </Words>
  );
}

/** The owner's own link: every page through the eyes of whoever is chosen. */
function Owned({ people, ...rest }: { people: LinkPeople; page: string; section?: string; onHash: (hash: string) => void }) {
  const { locale } = useWords();
  const seen = useSyncExternalStore(people.subscribe, people.seen);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `seen` is what the pages are made from
  const portal = useMemo(() => people.portal(locale)!, [people, locale, seen]);
  const client = people.who() === "client";
  return (
    <>
      <Strip people={people} seen={seen} />
      <div className={css.pages}>
        <Me key={seen.view} gateway={people.client} initial={client ? people.own() : undefined}>
          <Fetched>
            <Pages portal={portal} db={people.db} people={people} {...rest} />
          </Fetched>
        </Me>
      </div>
    </>
  );
}

function Pages({ portal, db, people, asking, page, section, onHash }: { portal: Portal; db: Db | null | undefined; people?: LinkPeople; asking?: boolean; page: string; section?: string; onHash: (hash: string) => void }) {
  const { who, circle } = useMe();
  const { say, routes, locale } = useWords();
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
    if (shown.current === page && page !== "nyckeln" && !page.startsWith("tips-") && !section) return;
    shown.current = page;
    // The Studio moves within itself.
    if (isStudio(page) && page !== "studio") return;
    if (page === "nyckeln" || page.startsWith("tips-")) document.getElementById("nyckeln")?.scrollIntoView();
    else if (section && document.getElementById(section)) document.getElementById(section)!.scrollIntoView();
    else scrollTo(0, clicked.current ? 0 : (places.current.get(page) ?? 0));
    clicked.current = false;
  }, [page, section]);

  // Whoever comes through a client's link is asked nothing about it. The code goes with the form if they send one.
  if (page.startsWith("tips-")) tipFrom(`?tips=${page.slice(5)}`);
  const cards = useMemo(() => cardsOf(portal), [portal]);
  const home = portal.homes.findIndex((h) => h.slug === page);
  useEffect(() => {
    document.title = home >= 0 ? `${portal.homes[home]!.address}, ${say.brand}` : `${say.brand}, ${say.agent}`;
  }, [home, portal, say]);

  if (isStudio(page)) {
    return (
      <Suspense>
        <StudioDoor db={db} people={people} page={page} />
      </Suspense>
    );
  }
  if (home >= 0) {
    return <HomeView key={page} home={portal.homes[home]!} next={portal.homes[(home + 1) % portal.homes.length]} agent={portal.agent} syncedAt={portal.syncedAt} now={now} rates={portal.guide?.rates} />;
  }
  if (page === "start" || page === "nyckeln" || page.startsWith("tips-")) return <EntranceView portal={cards} />;
  if (page === "bostader") return <HomesView portal={cards} />;
  if (knows(page)) {
    return (
      <Suspense fallback={<main id="innehall" className={css.asking} aria-busy="true" />}>
        <Know page={page} portal={cards} guide={portal.guide} locale={locale} />
      </Suspense>
    );
  }
  if (page === "sa-gar-det-till")
    return (
      <Suspense fallback={<main id="innehall" className={css.asking} aria-busy="true" />}>
        <Guide portal={portal} layer={portal.guide} />
      </Suspense>
    );
  if (page === "adam") return <AgentPage portal={cards} />;
  if (page === "integritet") return <PrivacyView agent={portal.agent} syncedAt={portal.syncedAt} />;
  if (asking && !people && (page.startsWith("nyckel-") || MINE.has(page))) return <main id="innehall" className={css.asking} aria-busy="true" data-light="night" />;
  if (page.startsWith("nyckel-")) return people ? <LinkKey key={page} people={people} code={page.slice(7)} /> : <KeyView page={{ code: "", door: "unknown" }} />;
  if (page === "logga-in" || (MINE.has(page) && who !== "client")) return <SignInView />;
  const sells = page === "forsaljning" ? portal.homes.filter((h) => circle.people[0]?.homes.some((x) => x.id === h.id && x.as === "seller")) : [];
  if (sells.length) return <SaleView homes={sells} agent={portal.agent} syncedAt={portal.syncedAt} now={now} />;
  if (page === "presentation" && circle.intakes.length) {
    return (
      <Suspense fallback={<main id="innehall" className={css.asking} aria-busy="true" />}>
        <Presented portal={cards} now={now} />
      </Suspense>
    );
  }
  if (page === "vardeboken") return <BookView agent={portal.agent} syncedAt={portal.syncedAt} rules={saleRulesOn(now.slice(0, 10), portal.guide?.rates)} />;
  if (page === "mitt-rum" || page === "forsaljning" || page === "presentation") return <RoomView portal={cards} now={now} />;
  if (page === "konto") return <AccountView agent={portal.agent} syncedAt={portal.syncedAt} />;
  return (
    <Message title={say.notFound.title} text={say.notFound.text}>
      <Link href={routes.homes} className="action">
        {say.notFound.action}
      </Link>
    </Message>
  );
}

function LinkKey({ people, code }: { people: LinkPeople; code: string }) {
  const { locale } = useWords();
  const [seen, setSeen] = useState<KeyPage>();
  useEffect(() => {
    let here = true;
    void people.peek(code, locale).then((p) => here && setSeen(p));
    return () => void (here = false);
  }, [people, code, locale]);
  return seen ? <KeyView page={seen} /> : null;
}

createRoot(document.getElementById("app")!).render(<App />);
