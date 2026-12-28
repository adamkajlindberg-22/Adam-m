"use client";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { entriesToCheck } from "@ljuset/domain/knowledge";
import { clearDue, deskTasks, sellerAnswers, isOwner, records, staffMay, tasksOf, type Circle, type Draft, type Library, type StaffCommand, type StudioCommand } from "@ljuset/domain";
import { AppearanceButton } from "@/components/Appearance";
import { Icon } from "@/components/Icon";
import { LanguageLink } from "@/components/LanguageLink";
import Link from "next/link";
import { useWords } from "@/lib/words";
import { StudioContext, useStudioWords, type StudioState } from "./context";
import { StudioError, type StudioGateway } from "./gateway";
import type { Work } from "./workshop/Darkroom";
import { Begin, Begun, fetchTheRest, fetchView, Later } from "./later";
import { unsaved } from "./handed";
import { Tasks } from "./Tasks";
import css from "./Studio.module.css";

const Find = lazy(() => import("./Find"));
const Preview = lazy(() => import("./Preview"));
const IntakePreview = lazy(() => import("./mandates/IntakePreview"));
/** The workshops are fetched when they are opened. */
const Darkroom = lazy(() => import("./workshop/Darkroom").then((m) => ({ default: m.Darkroom })));
const Director = lazy(() => import("./workshop/Director").then((m) => ({ default: m.Director })));
const Texts = lazy(() => import("./workshop/Texts").then((m) => ({ default: m.Texts })));
const Films = lazy(() => import("./workshop/Films").then((m) => ({ default: m.Films })));
const Posts = lazy(() => import("./workshop/Posts").then((m) => ({ default: m.Posts })));
const Series = lazy(() => import("./workshop/Series").then((m) => ({ default: m.Series })));

/** Every view and the tab it lies under. */
const UNDER: Record<string, string> = { hem: "bostader", bild: "bostader", serie: "bostader", regi: "bostader", text: "bostader", film: "bostader", inlagg: "bostader", ny: "bostader", fil: "bostader", kund: "kunder", "bjud-in": "kunder", intag: "kunder", salj: "bostader", visning: "visningar", profil: "mer", hamtningar: "mer", utskick: "mer", kunskap: "mer", regler: "mer", sakerhet: "mer", morgon: "", mal: "mer" };
const TABS = new Set(["", "bostader", "kunder", "visningar", "mer", "visa", "prov"]);
const WORKSHOPS = new Set(["bild", "serie", "regi", "text", "film", "inlagg"]);

interface Props {
  gateway: StudioGateway;
  /** What stands after the Studio in the address: "" for what to do, "bostader", "hem-<id>" and so on. */
  view: string;
  href(view: string): string;
  /** The Studio's address without a language. */
  here: string;
}

export function Studio({ gateway, view, href, here }: Props) {
  const { t, p } = useStudioWords();
  const { routes } = useWords();
  const [circle, setCircle] = useState<Circle>();
  const [library, setLibrary] = useState<Library>();
  const [error, setError] = useState<StudioError["code"]>();
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  /** Which answers someone must look at again. The answers themselves are many, so they come last. */
  const [toCheck, setToCheck] = useState<typeof entriesToCheck>();
  const drafts = useRef(new Map<string, Draft>());
  const work = useRef(new Map<string, Work>());
  const main = useRef<HTMLElement>(null);
  const [finding, setFinding] = useState(false);

  const load = useCallback(async () => {
    setError(undefined);
    try {
      const [homes, people] = await Promise.all([gateway.load(), gateway.people()]);
      setLibrary(homes);
      setCircle(people);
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
      library &&
      circle && {
        library,
        circle,
        gateway,
        me: circle.people.find((x) => x.id === gateway.me),
        may: (part) => staffMay(circle.people.find((x) => x.id === gateway.me), part),
        act: async (...commands: StaffCommand[]) =>
          !!(await run(async () => {
            for (const command of commands) setCircle(await gateway.act(command));
            setSaid(t.saved);
            return true;
          })),
        // Nothing is said when this fails: it is asked again in a moment.
        refresh: () => gateway.people().then(setCircle, () => {}),
        voice: (client, sound) => run(() => gateway.voice(client, sound)),
        intakePicture: (client, file) => run(() => gateway.intakePicture(client, file)),
        drafts: drafts.current,
        work: work.current,
        develop: async (asked) => {
          const made = await run(() => gateway.develop(asked));
          if (made) setLibrary(made.library);
          return made?.id;
        },
        keepFilm: async (asked, film) => {
          const kept = await run(() => gateway.keepFilm(asked, film));
          if (kept) setLibrary(kept.library);
          return kept?.id;
        },
        askModel: async (asked) => {
          const got = await run(() => gateway.askModel(asked));
          if (!got || "why" in got) return got;
          setLibrary(got.library);
          return { id: got.id, test: got.library.results[got.id]!.test };
        },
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
    [library, circle, busy, href, run, gateway, t],
  );

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 4000);
    return () => clearTimeout(timer);
  }, [said]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => (drafts.current.size > 0 || work.current.size > 0 || unsaved.size > 0) && e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") e.preventDefault(), setFinding(true);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  // "hem-<id>.pictures" is one home, opened at its pictures.
  const [, asked = view, id = "", part] = /^(hem|visa|bild|serie|regi|text|film|inlagg|kund|visning|intag|prov|salj)-([^.]+)(?:\.([\w-]+))?$/.exec(view) ?? [];
  // An address nobody knows leads to what there is to do.
  const kind = asked in UNDER || TABS.has(asked) ? asked : "";

  const ready = !!state;
  // What the address asks for is fetched beside the library, not after it, and the rest when both have come.
  useEffect(() => void fetchView(kind === "intag" ? (id === "nytt" ? "intag-nytt" : id ? "intag" : "intag-alla") : kind), [kind, id]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      void fetchTheRest();
      void import("@ljuset/domain/knowledge").then((m) => setToCheck(() => m.entriesToCheck));
    }, 1200);
    return () => clearTimeout(timer);
  }, [ready]);
  /** A new view starts from its heading, for the eye and for a screen reader. The first one stays where it is, unless its address names a part. */
  const shown = useRef(kind === "hem" && part ? undefined : view);
  const begin = useCallback(() => {
    if (shown.current === view) return;
    shown.current = view;
    scrollTo(0, 0);
    const at = part && document.getElementById(part);
    if (at) {
      if (at instanceof HTMLDetailsElement) at.open = true;
      at.scrollIntoView({ block: "start" });
      at.querySelector("summary")?.focus({ preventScroll: true });
    } else main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [view, part]);

  const count = state ? (state.may("homes") ? tasksOf(state.library).length + (toCheck?.(state.library, new Date().toISOString().slice(0, 10)).length ?? 0) : 0) + deskOf(state).length : 0;
  const tabs = [
    ["", t.nav.tasks, count],
    ...(!state || state.may("homes") ? ([["bostader", t.nav.homes, 0]] as const) : []),
    ...(!state || state.may("clients") ? ([["kunder", p.nav.clients, 0]] as const) : []),
    ...(!state || state.may("viewings") ? ([["visningar", p.nav.viewings, 0]] as const) : []),
    ["mer", p.nav.more, 0],
  ] as const;
  const current = UNDER[kind] ?? kind;
  const owner = isOwner(state?.me);
  const made = (id: string) => !!state?.circle.intakes.some((i) => i.id === id);
  const known = (id: string) => !!state && records(state.library).some((r) => r.stored.listing.id === id);

  if (state && (kind === "visa" || (kind === "prov" && made(id)))) {
    return (
      <StudioContext value={state}>
        <Begin value={begin}>
          <Suspense fallback={<p className={css.loading}>{t.source.fetching}</p>}>
            <Begun>{kind === "visa" ? <Preview id={id} /> : <IntakePreview id={id} />}</Begun>
          </Suspense>
        </Begin>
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
          <button type="button" className={css.findButton} aria-haspopup="dialog" aria-label={t.find.title} title={t.find.keys} disabled={!state} onClick={() => setFinding(true)}>
            <Icon name="search" />
          </button>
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
            <Begin value={begin}>
              {kind === "" && (
                <Begun>
                  <Tasks />
                </Begun>
              )}
              {state.may("homes") && (
                <>
                  {kind === "bostader" && <Later view="bostader" waiting={<Waiting />} />}
                  {kind === "kunskap" && <Later view="kunskap" waiting={<Waiting />} />}
                  {kind === "ny" && <Later view="ny" key="ny" waiting={<Waiting />} />}
                  {kind === "hem" && (known(id) ? <Later view="hem" key={view} id={id} part={part} waiting={<Waiting />} /> : <Later view="bostader" waiting={<Waiting />} />)}
                  {WORKSHOPS.has(kind) && known(id) && (
                    <Suspense fallback={<Waiting />}>
                      <Begun>
                        {kind === "bild" && part && <Darkroom key={view} homeId={id} id={part} />}
                        {kind === "regi" && <Director key={view} id={id} />}
                        {kind === "film" && <Films key={view} id={id} />}
                        {kind === "inlagg" && <Posts key={view} id={id} />}
                        {kind === "text" && <Texts key={view} id={id} />}
                        {kind === "serie" && <Series key={view} homeId={id} />}
                      </Begun>
                    </Suspense>
                  )}
                  {kind === "salj" && (known(id) ? <Later view="salj" key={id} id={id} waiting={<Waiting />} /> : <Later view="bostader" waiting={<Waiting />} />)}
                  {kind === "fil" && <Later view="fil" waiting={<Waiting />} />}
                  {kind === "profil" && <Later view="profil" waiting={<Waiting />} />}
                  {kind === "hamtningar" && <Later view="hamtningar" waiting={<Waiting />} />}
                </>
              )}
              {kind === "kunder" && <Later view="kunder" waiting={<Waiting />} />}
              {kind === "bjud-in" && <Later view="bjud-in" waiting={<Waiting />} />}
              {state.may("clients") && (kind === "intag" || kind === "prov") && (id === "nytt" ? <Later view="intag-nytt" waiting={<Waiting />} /> : made(id) ? <Later view="intag" key={id} id={id} waiting={<Waiting />} /> : <Later view="intag-alla" waiting={<Waiting />} />)}
              {kind === "morgon" && <Later view="morgon" waiting={<Waiting />} />}
              {kind === "mal" && owner && <Later view="mal" waiting={<Waiting />} />}
              {kind === "kund" && (state.circle.people.some((x) => x.id === id) ? <Later view="kund" key={id} id={id} waiting={<Waiting />} /> : <Later view="kunder" waiting={<Waiting />} />)}
              {kind === "visningar" && <Later view="visningar" waiting={<Waiting />} />}
              {kind === "visning" && <Later view="visning" key={view} listingId={id} day={part ?? ""} waiting={<Waiting />} />}
              {kind === "mer" && <Later view="mer" waiting={<Waiting />} />}
              {kind === "utskick" && <Later view="utskick" waiting={<Waiting />} />}
              {kind === "regler" && owner && <Later view="regler" waiting={<Waiting />} />}
              {kind === "sakerhet" && <Later view="sakerhet" waiting={<Waiting />} />}
            </Begin>
          </StudioContext>
        )}
        {state && kind === "mer" && (
          <Link href={routes.start} className={css.portal}>
            {t.nav.portal}
          </Link>
        )}
        {state && gateway.leave && kind === "mer" && (
          <button type="button" className={css.leave} onClick={() => gateway.leave!().then(() => location.reload())}>
            {t.nav.leave}
          </button>
        )}
      </main>
      {finding && state && (
        <StudioContext value={state}>
          <Suspense>
            <Find onClose={() => setFinding(false)} />
          </Suspense>
        </StudioContext>
      )}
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

/** What waits for Adam among the clients. An assistant is only told about what they may do something about. */
export const deskOf = ({ circle, library, may, me }: Pick<StudioState, "circle" | "library" | "may" | "me">) => {
  const draft = (id: string) => records(library).some((r) => r.stored.listing.id === id && r.state === "draft");
  const answers = may("homes") ? sellerAnswers(circle, library) : [];
  return answers.concat(deskTasks(clearDue(circle, new Date().toISOString()), new Date().toISOString(), draft).filter((x) => (x.kind === "follow-up" ? may("viewings") : x.kind === "preview-over" ? isOwner(me) : may("clients"))));
};

/** The shape of the first view, so nothing jumps when the library arrives. */
const Waiting = () => (
  <div className={css.waiting} aria-busy="true">
    <i />
    <i />
    <i />
  </div>
);
