"use client";
import Link from "next/link";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Header } from "@/components/Header";
import { routes as base } from "@/lib/routes";
import { useMe } from "./me";
import { useClientWords } from "./words";
import css from "./Client.module.css";

const never = () => () => {};

export function SignInView() {
  const { t, say, routes } = useClientWords();
  const { gateway } = useMe();
  const id = useId();
  const [error, setError] = useState<"invalid" | "wait" | "failed" | "passkey">();
  const [sentTo, setSentTo] = useState<string>();
  const [busy, setBusy] = useState(false);
  const done = useRef<HTMLHeadingElement>(null);
  const passkey = useSyncExternalStore(never, () => !!gateway.passkeys?.possible(), () => false);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("email") as HTMLInputElement;
    const email = field.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError("invalid");
      return field.focus();
    }
    setBusy(true);
    const status = await gateway.askForLink(email).catch(() => "failed" as const);
    setBusy(false);
    if (status !== "sent") return setError(status);
    setSentTo(email);
    requestAnimationFrame(() => done.current?.focus());
  }
  async function enter() {
    setBusy(true);
    const result = await gateway.passkeys!.enter().catch(() => undefined);
    setBusy(false);
    if (!result) return setError("passkey");
    gateway.go(result.staff ? routes.studio : routes.room);
  }
  const words = { invalid: t.signIn.invalid, wait: say.form.wait, failed: say.form.failed, passkey: t.signIn.passkeyFailed };
  return (
    <div className={css.narrow} data-light="night">
      <Header here={base.signIn} />
      <main id="innehall" className={css.door}>
        {sentTo ? (
          <>
            <h1 ref={done} tabIndex={-1}>
              {t.signIn.sent.title}
            </h1>
            <p className="lead">{t.signIn.sent.text(sentTo)}</p>
            <p className="soft">{t.signIn.sentTest}</p>
          </>
        ) : (
          <>
            <h1>{t.signIn.title}</h1>
            <p className="lead">{t.signIn.text}</p>
            <form onSubmit={send} noValidate>
              <div className={css.field}>
                <label htmlFor={id}>{t.signIn.email}</label>
                <input id={id} name="email" type="email" autoComplete="email" inputMode="email" aria-invalid={error === "invalid"} aria-describedby={error && `${id}-error`} onInput={() => setError(undefined)} />
              </div>
              {error && (
                <p id={`${id}-error`} className={css.error} role="alert">
                  {words[error]}
                </p>
              )}
              <button type="submit" className="action" disabled={busy}>
                {t.signIn.send}
              </button>
            </form>
            {passkey && (
              <div className={css.other}>
                <button type="button" className={css.second} disabled={busy} onClick={enter}>
                  {t.signIn.passkey}
                </button>
                <p className="soft">{t.signIn.passkeyHint}</p>
              </div>
            )}
            <p className={css.other}>
              <span>{t.signIn.noKey}</span>{" "}
              <Link href={routes.key} className="quiet">
                {t.signIn.ask}
              </Link>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
