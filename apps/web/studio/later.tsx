"use client";
import { createContext, use, useEffect, useSyncExternalStore, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { useStudioWords } from "./context";
import css from "./Studio.module.css";

/** Every view of the Studio but the first, by its name in the address. Each is fetched when it is needed, so that the Studio opens fast on a phone. */
const VIEWS = {
  bostader: () => import("./Homes").then((m) => m.Homes),
  ny: () => import("./HomeEditor").then((m) => m.HomeEditor),
  hem: () => import("./HomeEditor").then((m) => m.HomeEditor),
  salj: () => import("./mandates/SaleDesk").then((m) => m.SaleDesk),
  kunskap: () => import("./Knowledge").then((m) => m.Knowledge),
  fil: () => import("./FileImport").then((m) => m.FileImport),
  profil: () => import("./Profile").then((m) => m.Profile),
  hamtningar: () => import("./Log").then((m) => m.Log),
  kunder: () => import("./people/Clients").then((m) => m.Clients),
  "bjud-in": () => import("./people/Invite").then((m) => m.Invite),
  kund: () => import("./people/Client").then((m) => m.Client),
  intag: () => import("./mandates/IntakeEditor").then((m) => m.IntakeEditor),
  "intag-alla": () => import("./mandates/Intakes").then((m) => m.IntakeRoom),
  "intag-nytt": () => import("./mandates/Intakes").then((m) => m.NewIntake),
  morgon: () => import("./mandates/Today").then((m) => m.MorningLetter),
  mal: () => import("./mandates/Today").then((m) => m.GoalsView),
  visningar: () => import("./people/ViewingsDesk").then((m) => m.ViewingsDesk),
  visning: () => import("./people/ViewingMode").then((m) => m.ViewingMode),
  mer: () => import("./people/More").then((m) => m.More),
  utskick: () => import("./people/Outbox").then((m) => m.Outbox),
  regler: () => import("./people/Rules").then((m) => m.Rules),
  sakerhet: () => import("./people/Security").then((m) => m.Security),
};
type Name = keyof typeof VIEWS;
type PropsOf<N extends Name> = ComponentProps<Awaited<ReturnType<(typeof VIEWS)[N]>>>;

const here = new Map<string, ComponentType<object>>();
const asked = new Map<string, Promise<void>>();
/** What could not be fetched the last time it was asked for. */
const missed = new Set<string>();
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** Fetches a view once. One that could not be fetched is asked for again the next time. */
export function fetchView(name: string): Promise<void> {
  if (here.has(name) || !Object.hasOwn(VIEWS, name)) return Promise.resolve();
  const under = asked.get(name);
  if (under) return under;
  const coming = VIEWS[name as Name]().then(
    (view) => {
      here.set(name, view as ComponentType<object>);
      missed.delete(name);
      tell();
    },
    () => {
      asked.delete(name);
      missed.add(name);
      tell();
    },
  );
  asked.set(name, coming);
  return coming;
}
/** Asks once more. A view that is still missing is gone since a newer version was put out, and comes with the page. */
const fetchAgain = async (name: string) => {
  await fetchView(name);
  if (!here.has(name) && navigator.onLine) location.reload();
};
/** When there is nothing else to do, the rest is fetched too. Then every tab opens at once. */
export const fetchTheRest = async () => {
  for (const name of Object.keys(VIEWS)) await fetchView(name);
};

/** What is done once when a view has come in place: up to its heading. Never later, when someone may be in the middle of something. */
export const Begin = createContext(() => {});
export function Begun({ children }: { children: ReactNode }) {
  const begin = use(Begin);
  useEffect(begin, [begin]);
  return children;
}

export function Later<N extends Name>({ view, waiting, ...props }: { view: N; waiting: ReactNode } & PropsOf<N>) {
  const View = useSyncExternalStore(subscribe, () => here.get(view), () => undefined);
  const gone = useSyncExternalStore(subscribe, () => missed.has(view), () => false);
  const { t } = useStudioWords();
  useEffect(() => void fetchView(view), [view]);
  if (!View && gone)
    return (
      <div className={css.stop} role="alert">
        <p className="lead">{t.errors.load}</p>
        <button type="button" className="action" onClick={() => void fetchAgain(view)}>
          {t.errors.again}
        </button>
      </div>
    );
  return View ? (
    <Begun>
      <View {...props} />
    </Begun>
  ) : (
    waiting
  );
}
