"use client";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { records, tasksOf, type Draft, type Library, type StudioCommand } from "@ljuset/domain";
import { AppearanceButton } from "@/components/Appearance";
import { LanguageLink } from "@/components/LanguageLink";
import Link from "next/link";
import { useWords } from "@/lib/words";
import { StudioContext, useStudioWords, type StudioState } from "./context";
import { StudioError, type StudioGateway } from "./gateway";
import { FileImport } from "./FileImport";
import { HomeEditor } from "./HomeEditor";
import { Homes } from "./Homes";
import { Log } from "./Log";
import { Profile } from "./Profile";
import { Tasks } from "./Tasks";
import css from "./Studio.module.css";

const Preview = lazy(() => import("./Preview"));

interface Props {
  gateway: StudioGateway;
  /** What stands after the Studio in the address: "" for what to do, "bostader", "hem-<id>" and so on. */
  view: string;
  href(view: string): string;
  /** The Studio's address without a language. */
  here: string;
}

export function Studio({ gateway, view, href, here }: Props) {
  const { t } = useStudioWords();
  const { routes } = useWords();
  const [library, setLibrary] = useState<Library>();
  const [error, setError] = useState<StudioError["code"]>();
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const drafts = useRef(new Map<string, Draft>());
  const main = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setLibrary(await gateway.load());
    } catch (e) {
      setError(e instanceof StudioError && e.code !== "network" ? e.code : "load");
    }
  }, [gateway]);
  useEffect(() => void load(), [load]);

  /** One thing at a time, in the order Adam did them. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const run = useCallback(<T,>(work: () => Promise<T>): Promise<T | undefined> => {
    const next = line.current.then(async () => {
      setBusy(true);
      setError(undefined);
      try {
        return await work();
      } catch (e) {
        setSaid("");
        setError(e instanceof StudioError ? e.code : "network");
        return undefined;
      } finally {
        setBusy(false);
      }
    });
    line.current = next;
    return next;
  }, []);

  const state = useMemo<StudioState | undefined>(
    () =>
      library && {
        library,
        drafts: drafts.current,
        busy,
        href,
        send: async (...commands: StudioCommand[]) => {
          const done = await run(async () => {
            for (const command of commands) setLibrary(await gateway.send(command));
            setSaid(t.saved);
            return true;
          });
          return !!done;
        },
        upload: async (files, kind, onEach) => {
          const kept = [];
          for (const [i, file] of files.entries()) {
            onEach?.(i + 1);
            const one = await run(() => gateway.upload(file, kind));
            if (!one) break;
            kept.push(one);
            setLibrary((l) => l && { ...l, media: one.picture ? { ...l.media, [one.id]: one.picture } : l.media, documents: one.document ? { ...l.documents, [one.id]: one.document } : l.documents });
          }
          return kept;
        },
        fetchNow: gateway.fetchNow && (async () => void (await run(async () => setLibrary(await gateway.fetchNow!())))),
      },
    [library, busy, href, run, gateway, t],
  );

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 4000);
    return () => clearTimeout(timer);
  }, [said]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => drafts.current.size > 0 && e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  // "hem-<id>.pictures" is one home, opened at its pictures.
  const [, kind = view, id = "", part] = /^(hem|visa)-([^.]+)(?:\.(\w+))?$/.exec(view) ?? [];

  /** A new view starts from its heading, for the eye and for a screen reader. */
  const shown = useRef(view);
  const ready = !!state;
  useEffect(() => {
    if (!ready || shown.current === view) return;
    shown.current = view;
    scrollTo(0, 0);
    const at = part && document.getElementById(part);
    if (at) {
      at.scrollIntoView({ block: "start" });
      at.querySelector("summary")?.focus({ preventScroll: true });
    } else main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [view, part, ready]);

  const count = library ? tasksOf(library).length : 0;
  const tabs = [
    ["", t.nav.tasks, count],
    ["bostader", t.nav.homes, 0],
    ["profil", t.nav.profile, 0],
    ["hamtningar", t.nav.log, 0],
  ] as const;
  const current = kind === "hem" || kind === "ny" || kind === "fil" ? "bostader" : kind;

  if (state && kind === "visa") {
    return (
      <StudioContext value={state}>
        <Suspense fallback={<p className={css.loading}>{t.source.fetching}</p>}>
          <Preview id={id} />
        </Suspense>
      </StudioContext>
    );
  }
  return (
    <div className={css.studio}>
      <header className={css.header}>
        <a href={href("")} className={css.brand}>
          {t.title}
        </a>
        <nav className={css.tabs} aria-label={t.nav.label}>
          {tabs.map(([to, name, n]) => (
            <a key={to} href={href(to)} aria-current={to === current ? "page" : undefined}>
              {name}
              {n > 0 && <span className={css.count}>{n}</span>}
            </a>
          ))}
        </nav>
        <div className={css.end}>
          <Link href={routes.start} className={css.portal}>
            {t.nav.portal}
          </Link>
          <LanguageLink here={here} />
          <AppearanceButton />
        </div>
      </header>
      <main id="innehall" ref={main} className={css.main}>
        {!state ? (
          error ? (
            <div className={css.stop}>
              <p className="lead">{t.errors[error]}</p>
              <button type="button" className="action" onClick={load}>
                {t.errors.again}
              </button>
            </div>
          ) : (
            <Waiting />
          )
        ) : (
          <StudioContext value={state}>
            {kind === "" && <Tasks />}
            {kind === "bostader" && <Homes />}
            {kind === "ny" && <HomeEditor key="ny" />}
            {kind === "hem" && (records(state.library).some((r) => r.stored.listing.id === id) ? <HomeEditor key={view} id={id} part={part} /> : <Homes />)}
            {kind === "fil" && <FileImport />}
            {kind === "profil" && <Profile />}
            {kind === "hamtningar" && <Log />}
          </StudioContext>
        )}
        {state && gateway.leave && (
          <button type="button" className={css.leave} onClick={() => gateway.leave!().then(() => location.reload())}>
            {t.nav.leave}
          </button>
        )}
      </main>
      <div className={css.notice} role="status" data-shown={!!said || undefined}>
        {said}
      </div>
      {state && error && (
        <div className={css.failed} role="alert">
          <p>{t.errors[error]}</p>
          <button type="button" onClick={() => setError(undefined)}>
            {t.home.pictures.done}
          </button>
        </div>
      )}
    </div>
  );
}

/** The shape of the first view, so nothing jumps when the library arrives. */
const Waiting = () => (
  <div className={css.waiting} aria-busy="true">
    <i />
    <i />
    <i />
  </div>
);
