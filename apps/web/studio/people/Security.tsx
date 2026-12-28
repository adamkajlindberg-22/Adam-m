"use client";
import { useEffect, useId, useState } from "react";
import { Passkeys } from "@/client/Passkeys";
import { useStudio, useStudioWords } from "../context";
import type { SecurityGateway } from "../gateway";
import { Qr } from "./common";
import css from "../Studio.module.css";

export function Security() {
  const { gateway } = useStudio();
  const { p } = useStudioWords();
  const words = p.security;
  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      {gateway.security ? <Locks security={gateway.security} /> : <p className="lead">{words.link}</p>}
    </>
  );
}

function Locks({ security }: { security: SecurityGateway }) {
  const { p } = useStudioWords();
  const words = p.security;
  const [phone, setPhone] = useState<boolean>();
  const [adding, setAdding] = useState(false);
  const [alone, setAlone] = useState(false);
  useEffect(() => void security.state().then((s) => setPhone(s.phone), () => {}), [security]);
  return (
    <>
      <p className="lead">{words.text}</p>
      <div className={css.rules}>
        <section>
          <h2>{words.passkeys}</h2>
          <p>{words.passkeysText}</p>
          {security.passkeys.possible() && <Passkeys passkeys={security.passkeys} />}
        </section>
        <section>
          <h2>{words.phone}</h2>
          <p>{phone === undefined ? "" : phone ? words.phoneOn : words.phoneOff}</p>
          {phone === false &&
            (adding ? (
              <PhoneCode security={security} fresh onOpen={() => (setPhone(true), setAdding(false))} />
            ) : (
              <button type="button" className={css.second} onClick={() => setAdding(true)}>
                {words.phoneAdd}
              </button>
            ))}
        </section>
        <section>
          <button type="button" className={css.second} onClick={() => security.leaveOthers().then(() => setAlone(true), () => {})}>
            {words.others}
          </button>
          <p role="status">{alone ? words.othersDone : ""}</p>
        </section>
      </div>
    </>
  );
}

/** A code from an authenticator app. `fresh` first shows the secret that the app needs. */
export function PhoneCode({ security, fresh, onOpen }: { security: SecurityGateway; fresh?: boolean; onOpen: () => void }) {
  const { p, say } = useStudioWords();
  const words = p.gate;
  const id = useId();
  const [secret, setSecret] = useState<string>();
  const [problem, setProblem] = useState<"wrong" | "wait" | "failed">();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!fresh) return;
    let here = true;
    security.beginPhone().then((s) => here && setSecret(s), () => here && setProblem("failed"));
    return () => void (here = false);
  }, [fresh, security]);
  async function enter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("code") as HTMLInputElement;
    setBusy(true);
    const result = await security.showCode(field.value.replace(/\D/g, "")).catch(() => "failed" as const);
    setBusy(false);
    if (result === "open") return onOpen();
    setProblem(result);
    field.select();
  }
  const name = say.brand;
  return (
    <form onSubmit={enter} className={css.sheetForm} noValidate>
      {secret && (
        <div className={css.share}>
          <Qr text={`otpauth://totp/${encodeURIComponent(name)}:${encodeURIComponent(say.nav.studio)}?secret=${secret}&issuer=${encodeURIComponent(name)}`} label={words.app} className={css.qr} />
          <div>
            <p>{words.app}</p>
            <p>
              <span className="soft">{words.secret}</span>
              <br />
              <code className={css.url}>{secret.replace(/(.{4})/g, "$1 ").trim()}</code>
            </p>
          </div>
        </div>
      )}
      <div className={css.field}>
        <label htmlFor={id}>{words.code}</label>
        <input id={id} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} aria-invalid={!!problem} aria-describedby={problem && `${id}-error`} onInput={() => setProblem(undefined)} />
        {problem && (
          <p id={`${id}-error`} className={css.error} role="alert">
            {words[problem]}
          </p>
        )}
      </div>
      <button type="submit" className="action" disabled={busy}>
        {words.enter}
      </button>
    </form>
  );
}
