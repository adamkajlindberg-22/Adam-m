"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { newId, type Cards, type TalkTurn } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Icon } from "@/components/Icon";
import { ClientError, type AiState } from "@/client/gateway";
import { useMe } from "@/client/me";
import client from "@/client/Client.module.css";
import { takeHanded } from "@/lib/ask-store";
import { chooseKind } from "@/lib/lead-kind";
import { routes as base } from "@/lib/routes";
import { canSpeak, dictate } from "@/lib/speech";
import { useWords } from "@/lib/words";
import { AnswerBlock, Paragraphs, Suggestions } from "./Answer";
import css from "./Ask.module.css";

const LONGEST = 1000;
const never = () => () => {};

/** Questions to the portal. The answers show where each thing stands, and nobody but the one who asks can read them. */
export function AskView({ portal }: { portal: Cards }) {
  const { routes, locale } = useWords();
  const k = knowledgeTexts(locale).ask;
  const { who } = useMe();
  return (
    <>
      <Header here={base.ask} />
      {who === "none" ? (
        <main id="innehall" className={css.page} style={{ paddingBottom: "var(--band)" }}>
          <div className={css.head}>
            <h1>{k.title}</h1>
            <p className="lead">{k.closed}</p>
          </div>
          <p className={css.gate}>
            <Link href={routes.signIn} className={client.second}>
              {k.signIn}
            </Link>
            <Link href={routes.key} className="action" onClick={() => chooseKind("access")}>
              {k.access}
            </Link>
          </p>
          <section className={css.start}>
            <h2>{k.samples}</h2>
            <ul className={css.suggestions}>
              {k.starters(portal.homes[0]?.address).map((q) => (
                <li key={q}>
                  <p className={css.sample}>{q}</p>
                </li>
              ))}
            </ul>
          </section>
        </main>
      ) : (
        <Talk key={who} portal={portal} />
      )}
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}

function Talk({ portal }: { portal: Cards }) {
  const { format, locale } = useWords();
  const words = knowledgeTexts(locale);
  const k = words.ask;
  const { who, person, circle, gateway, send, busy, answered } = useMe();
  const id = useId();
  const [talkId, setTalkId] = useState(newId);
  const [here, setHere] = useState("");
  const [text, setText] = useState("");
  const [state, setState] = useState<AiState>();
  const [live, setLive] = useState<{ question: string; text: string; at?: string }>();
  const [error, setError] = useState<{ question: string; code: ClientError["code"] }>();
  /** Whoever works here has no room of their own to keep a talk in, so it lasts as long as the page. */
  const [loose, setLoose] = useState<TalkTurn[]>([]);
  const [toAdam, setToAdam] = useState<string[]>([]);
  const [sure, setSure] = useState(false);
  const stop = useRef<AbortController>(undefined);
  const pen = useRef<HTMLTextAreaElement>(null);
  const last = useRef<HTMLDivElement>(null);

  const talk = circle.talks.find((t) => t.id === talkId);
  const turns = talk?.turns ?? loose;
  const others = useMemo(() => circle.talks.filter((t) => t.id !== talkId && t.turns.length).sort((a, b) => b.turns.at(-1)!.at.localeCompare(a.turns.at(-1)!.at)), [circle.talks, talkId]);
  const home = portal.homes.find((h) => h.id === here);

  const ask = useCallback(
    async (question: string, about?: string) => {
      const said = question.trim().slice(0, LONGEST);
      if (!said) return pen.current?.focus();
      stop.current?.abort();
      const now = (stop.current = new AbortController());
      setText("");
      setError(undefined);
      setLive({ question: said, text: "" });
      requestAnimationFrame(() => last.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
      try {
        const done = await gateway.ask(
          { talkId, question: said, locale, ...(about ? { here: about } : {}) },
          (e) => {
            if (now.signal.aborted) return;
            if (e.type === "looking") setLive((l) => l && { ...l, at: e.at });
            if (e.type === "text") setLive((l) => l && { ...l, text: l.text + e.text });
          },
          now.signal,
        );
        if (now.signal.aborted) return;
        answered(talkId, done.turn);
        setLoose((all) => [...all, done.turn]);
        setState(done.state);
        setLive(undefined);
      } catch (e) {
        if (now.signal.aborted) return;
        setLive(undefined);
        setError({ question: said, code: e instanceof ClientError ? e.code : "network" });
      }
    },
    [gateway, talkId, locale, answered],
  );

  // What was written on another page is asked here, once it is clear who will answer.
  const handed = useRef<ReturnType<typeof takeHanded>>(undefined);
  useEffect(() => {
    let present = true;
    const got = (handed.current ??= takeHanded());
    if (got?.here) setHere(got.here);
    if (got?.question) setText(got.question);
    void gateway.askState().then(
      (s) => {
        if (!present) return;
        setState(s);
        if (got?.question && s !== "no-consent" && handed.current) {
          handed.current = undefined;
          void ask(got.question, got.here);
        }
      },
      () => present && setState("off"),
    );
    return () => void (present = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page opens
  }, []);
  useEffect(() => () => stop.current?.abort(), []);

  const allow = async (yes: boolean) => {
    if (yes) {
      if (!(await send({ do: "ai", yes }))) return;
      setState("on");
    } else setState("off");
    if (text.trim()) void ask(text, here || undefined);
    else pen.current?.focus();
  };
  const begin = (next: string) => {
    stop.current?.abort();
    setTalkId(next);
    setLoose([]);
    setLive(undefined);
    setError(undefined);
    setSure(false);
    scrollTo({ top: 0 });
    pen.current?.focus({ preventScroll: true });
  };
  const adam = (turn: TalkTurn) => async () => {
    const about = turn.answer.listingId ?? (here || undefined);
    if (await send({ do: "ask", id: newId(), kind: "question", text: turn.question, ...(about ? { listingId: about } : {}) })) setToAdam((all) => [...all, turn.id]);
  };
  const quiet = turns.length === 0 && !live && !error;
  const note = state === "spent" ? k.talk.spent : state === "enough" ? k.talk.withdrawn : undefined;

  return (
    <main id="innehall" className={css.page}>
      <div className={css.head} data-small={quiet ? undefined : ""}>
        <h1>{k.title}</h1>
        <p>{state === undefined || state === "on" || state === "no-consent" ? k.who : k.whoSources}</p>
        {note && <p className="soft">{note}</p>}
      </div>

      {state === "no-consent" && (
        <section className={css.consent} aria-labelledby={`${id}-consent`}>
          <h2 id={`${id}-consent`}>{k.consent.title}</h2>
          <p>{k.consent.text}</p>
          <p className={client.acts}>
            <button type="button" className={client.second} disabled={busy} onClick={() => allow(true)}>
              {k.consent.yes}
            </button>
            <button type="button" className={client.small} onClick={() => allow(false)}>
              {k.consent.no}
            </button>
          </p>
        </section>
      )}

      {(turns.length > 0 || live || error) && (
        <div className={css.turns}>
          {turns.map((t) => (
            <AnswerBlock key={t.id} question={t.question} answer={t.answer} homes={portal.homes} onAsk={(q) => ask(q, here || undefined)} onAdam={person && who === "client" ? adam(t) : undefined} sent={toAdam.includes(t.id)} />
          ))}
          <div ref={last} aria-live="polite" aria-busy={!!live}>
            {live && (
              <div className={`${css.turn} ${css.live}`}>
                <h2 className={css.question}>{live.question}</h2>
                <div className={css.answer}>{live.text ? <Paragraphs text={live.text} /> : <p className={css.looking}>{(live.at && k.lookingAt[live.at]) || k.looking}</p>}</div>
              </div>
            )}
            {error && (
              <div className={css.turn} role="alert">
                <h2 className={css.question}>{error.question}</h2>
                <div className={css.answer}>
                  <p>{error.code === "wait" ? k.wait : k.failed}</p>
                  <p>
                    <button type="button" className={client.second} onClick={() => ask(error.question, here || undefined)}>
                      {k.again}
                    </button>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {quiet && (
        <section className={css.start} aria-labelledby={`${id}-start`}>
          <h2 id={`${id}-start`}>{k.start}</h2>
          <Suggestions questions={k.starters(home?.address)} onAsk={(q) => ask(q, here || undefined)} />
        </section>
      )}

      {who === "client" && talk && (
        <div className={css.foot}>
          <p className="soft">{talk.sharedAt ? k.talk.shared(format.date(new Date(talk.sharedAt))) : k.talk.private}</p>
          <p className={client.acts}>
            {(!talk.sharedAt || talk.turns.at(-1)!.at > talk.sharedAt) && (
              <button type="button" className={client.second} disabled={busy} onClick={() => send({ do: "ask", id: newId(), kind: "question", text: talk.turns.at(-1)!.question, talkId, ...(talk.listingId ? { listingId: talk.listingId } : {}) })}>
                {k.talk.share}
              </button>
            )}
            <button type="button" className={client.small} onClick={() => begin(newId())}>
              {k.talk.new}
            </button>
            {!sure && (
              <button type="button" className={client.small} onClick={() => setSure(true)}>
                {k.talk.remove}
              </button>
            )}
          </p>
          {sure && (
            <div className={client.sure}>
              <p role="alert">{k.talk.sure}</p>
              <p className={client.acts}>
                <button type="button" className={client.second} disabled={busy} onClick={async () => (await send({ do: "forget-talk", id: talkId })) && begin(newId())}>
                  {k.talk.yes}
                </button>
                <button type="button" className={client.small} onClick={() => setSure(false)}>
                  {k.talk.no}
                </button>
              </p>
            </div>
          )}
        </div>
      )}

      {who === "client" && others.length > 0 && (
        <section className={css.start} aria-labelledby={`${id}-old`}>
          <h2 id={`${id}-old`}>{k.talk.old}</h2>
          <ul className={css.talks}>
            {others.slice(0, 12).map((t) => (
              <li key={t.id}>
                <div>
                  <strong>{t.turns[0]!.question}</strong>
                  <span className="soft">{format.date(new Date(t.turns.at(-1)!.at))}</span>
                </div>
                <button type="button" className={client.small} onClick={() => begin(t.id)}>
                  {k.talk.open}
                  <span className="sr">: {t.turns[0]!.question}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={css.pen}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(text, here || undefined);
          }}
        >
          {portal.homes.length > 0 && (
            <div className={css.about}>
              <label htmlFor={`${id}-about`}>{k.about}</label>
              <select id={`${id}-about`} value={here} onChange={(e) => setHere(e.target.value)}>
                <option value="">{k.aboutNone}</option>
                {portal.homes.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.address}
                  </option>
                ))}
              </select>
            </div>
          )}
          <textarea
            ref={pen}
            rows={1}
            maxLength={LONGEST}
            value={text}
            aria-label={k.label}
            placeholder={k.hint}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, as people expect. Shift and Enter makes a new line.
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void ask(text, here || undefined);
            }}
          />
          <Speak onText={setText} />
          {live ? (
            <button type="button" className={client.second} onClick={() => (stop.current?.abort(), setText(live.question), setLive(undefined))}>
              {k.stop}
            </button>
          ) : (
            <button type="submit" className="action">
              {k.send}
            </button>
          )}
        </form>
      </div>
    </main>
  );
}

/** Speaking in place of typing. Missing where the browser cannot turn speech into text. */
function Speak({ onText }: { onText: (text: string) => void }) {
  const { locale } = useWords();
  const k = knowledgeTexts(locale).ask;
  const { gateway } = useMe();
  const can = useSyncExternalStore(never, () => !!gateway.dictate || canSpeak(), () => false);
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);
  if (!can) return <span />;
  const press = () => {
    if (on) return stop.current?.();
    setFailed(false);
    setOn(true);
    stop.current = (gateway.dictate ?? dictate)({
      locale,
      heard: (text) => onText(text),
      ended: (bad) => {
        setOn(false);
        setFailed(bad);
      },
    });
  };
  return (
    <>
      <button type="button" className={css.speak} aria-pressed={on} aria-label={k.speak} title={k.speakNote} onClick={press}>
        <Icon name="speak" />
      </button>
      <p className={`${css.says} ${failed ? css.wrong : ""}`} role="status">
        {on ? `${k.listening} ${k.speakNote}` : failed ? k.speakFailed : ""}
      </p>
    </>
  );
}
