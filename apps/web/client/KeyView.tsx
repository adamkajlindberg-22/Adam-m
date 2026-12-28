"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { validateLead, type LeadErrors, type Picture } from "@ljuset/domain";
import { firstName } from "@ljuset/i18n/client";
import { Photo } from "@/components/Photo";
import { fullScreen } from "@/lib/src";
import type { KeyResult } from "./gateway";
import { useMe } from "./me";
import { useClientWords } from "./words";
import css from "./KeyView.module.css";

export interface KeyPage {
  code: string;
  door: KeyResult;
  kind?: "personal" | "viewing" | "signin";
  /** Whose key it is, or who is signed in already at a viewing. */
  name?: string;
  greeting?: string;
  /** What is seen through the door. */
  behind?: { picture: Picture; focus?: [number, number] };
  /** The home a viewing's key leads to. */
  home?: { slug: string; address: string };
  /** Leads straight to the presentation Adam has made. */
  opens?: "presentation";
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The first thing a client meets: a dark hall, and a door left ajar with the light on inside. */
export function KeyView({ page }: { page: KeyPage }) {
  const { t, say, routes } = useClientWords();
  const { gateway } = useMe();
  const router = useRouter();
  const [stopped, setStopped] = useState<KeyResult | undefined>(page.door === "open" || page.door === "ask-name" ? undefined : page.door);
  const [state, setState] = useState<"ajar" | "asking" | "open">("ajar");
  const [failed, setFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const viewing = page.kind === "viewing";

  const target = viewing && page.home ? routes.home(page.home.slug) : page.opens ? routes.presentation : routes.room;
  // The room is fetched while the client reads, so the door opens into something that is already there.
  useEffect(() => void (viewing && page.home && router.prefetch(target)), [router, target, viewing, page.home]);
  useEffect(() => void (stopped && title.current?.focus()), [stopped]);

  async function open(guest?: Parameters<typeof gateway.useKey>[1]) {
    setState("asking");
    setFailed(false);
    const result = await gateway.useKey(page.code, guest).catch(() => undefined);
    if (!result || result.status === "ask-name") {
      setState("ajar");
      setFailed(true);
      return;
    }
    if (result.status !== "open") return setStopped(result.status);
    setState("open");
    // The door swings while the next page is on its way. Nobody waits for it.
    if (!calm()) await wait(viewing ? 420 : 900);
    gateway.go(result.staff ? routes.studio : target);
  }

  if (stopped && stopped !== "open" && stopped !== "ask-name") {
    const words = t.key.stopped[stopped];
    return (
      <main id="innehall" className={css.hall} data-light="night" data-shut="">
        <div className={css.words}>
          <h1 ref={title} tabIndex={-1}>
            {words.title}
          </h1>
          <p className="lead">{words.text}</p>
          <p className={css.ways}>
            <Link href={routes.signIn} className="action">
              {t.key.signInLink}
            </Link>
            <Link href={routes.key} className="quiet">
              {t.signIn.ask}
            </Link>
          </p>
        </div>
      </main>
    );
  }
  const first = page.name && firstName(page.name);
  return (
    <main id="innehall" className={css.hall} data-light="night" data-state={state} data-viewing={viewing || undefined}>
      {page.behind && (
        <div className={css.door}>
          <Photo picture={page.behind.picture} sizes={fullScreen()} focus={page.behind.focus} priority alt="" />
        </div>
      )}
      <div className={css.words}>
        <h1 lang={viewing ? undefined : "sv"}>{viewing ? t.key.viewing.title(page.home?.address ?? "") : page.kind === "signin" ? t.key.signIn(first ?? "") : t.key.title(first ?? "")}</h1>
        {page.greeting ? (
          <blockquote className={css.greeting}>
            <p className="lead">{page.greeting}</p>
            <footer>{t.key.from}</footer>
          </blockquote>
        ) : (
          <p className="lead">{viewing ? (first ? t.key.viewing.back(first) : t.key.viewing.text) : page.kind === "signin" ? t.key.signInText : page.opens ? t.key.presentation : t.key.text}</p>
        )}
        {viewing && !first ? (
          <CheckIn busy={state !== "ajar"} onEnter={open} />
        ) : (
          <button type="button" className="action" disabled={state !== "ajar"} onClick={() => open()}>
            {viewing ? t.key.viewing.enter : t.key.open}
          </button>
        )}
        <p role="status" className={failed ? css.failed : "sr"}>
          {failed ? t.key.failed : state === "ajar" ? "" : t.key.opening}
        </p>
        {!viewing && page.kind === "personal" && <p className={css.fine}>{t.key.personal}</p>}
        {viewing && <p className={css.fine}>{t.key.viewing.note}</p>}
        {viewing && !first && (
          <p className={css.fine}>
            {t.key.viewing.known}{" "}
            <Link href={routes.signIn} className="quiet">
              {t.key.viewing.knownLink}
            </Link>
          </p>
        )}
      </div>
      <p className={css.brand} aria-hidden="true">
        {say.brand}
      </p>
    </main>
  );
}

/** Two fields that the phone fills in by itself, and one button. */
function CheckIn({ busy, onEnter }: { busy: boolean; onEnter: (guest: { name: string; contact: string; language: "sv" | "en"; marketing: boolean }) => void }) {
  const { t, say, locale } = useClientWords();
  const id = useId();
  const [errors, setErrors] = useState<LeadErrors>({});
  function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const guest = { name: String(data.get("name") ?? ""), contact: String(data.get("contact") ?? ""), language: locale, marketing: data.get("marketing") === "on" };
    const found = validateLead(guest);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    else onEnter(guest);
  }
  const field = (name: "name" | "contact", label: string, more: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className={css.field}>
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input id={`${id}-${name}`} name={name} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${id}-${name}-error` : undefined} onInput={() => errors[name] && setErrors({ ...errors, [name]: undefined })} {...more} />
      {errors[name] && (
        <p id={`${id}-${name}-error`} className={css.failed}>
          {say.form.errors[name][errors[name]]}
        </p>
      )}
    </div>
  );
  return (
    <form className={css.form} onSubmit={send} noValidate>
      {field("name", say.form.name, { autoComplete: "name", autoCapitalize: "words", enterKeyHint: "next" })}
      {field("contact", say.form.contact, { autoComplete: "tel", enterKeyHint: "go" })}
      <label className={css.check}>
        <input type="checkbox" name="marketing" />
        <span>
          {say.form.marketing} <small>{t.account.marketingText}</small>
        </span>
      </label>
      <button type="submit" className="action" disabled={busy}>
        {t.key.viewing.enter}
      </button>
    </form>
  );
}
