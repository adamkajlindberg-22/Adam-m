"use client";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { routes } from "@/lib/routes";
import { useStudioWords } from "./context";
import { peopleTexts } from "@ljuset/i18n/people";
import { PhoneCode } from "./people/Security";
import { serverGateway, serverSecurity } from "./gateway";
import { Studio } from "./Studio";
import css from "./Studio.module.css";

const subscribe = (l: () => void) => {
  addEventListener("hashchange", l);
  return () => removeEventListener("hashchange", l);
};
const href = (view: string) => `#${view || "start"}`;

export type Step = "key" | "set-up" | "second" | "inside";
type Have = { phone: boolean; passkey: boolean };

/** The Studio on the portal's own server, behind two locks. */
export function StudioGate({ start, have, me }: { start: Step; have?: Have; me?: string }) {
  const [step, setStep] = useState(start);
  const gateway = useMemo(() => serverGateway(me ?? "adam"), [me]);
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "");
  if (step === "inside") return <Studio gateway={gateway} view={hash === "start" ? "" : hash} href={href} here={routes.studio} />;
  // Which second lock there is, is only told to whoever has opened the first.
  if (step === "key") return <Door onOpen={() => location.reload()} />;
  return <Second fresh={step === "set-up"} have={have ?? { phone: false, passkey: false }} onOpen={() => setStep("inside")} />;
}

const never = () => () => {};
function Second({ fresh, have, onOpen }: { fresh: boolean; have: Have; onOpen: () => void }) {
  const { locale } = useStudioWords();
  const words = peopleTexts(locale).gate;
  const { passkeys } = serverSecurity;
  const possible = useSyncExternalStore(never, () => passkeys.possible(), () => false) && (fresh || have.passkey);
  const [phone, setPhone] = useState(!fresh && have.phone && !have.passkey);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const said = fresh ? words.setUp : words.second;
  async function touch() {
    setBusy(true);
    setFailed(false);
    const ok = await (fresh ? passkeys.add() : passkeys.enter()).then(() => true, () => false);
    setBusy(false);
    if (ok) onOpen();
    else setFailed(true);
  }
  return (
    <main id="innehall" className={css.door}>
      <h1>{said.title}</h1>
      <p className="lead">{said.text}</p>
      {possible && !phone && (
        <button type="button" className="action" disabled={busy} onClick={touch}>
          {fresh ? words.passkey : words.withPasskey}
        </button>
      )}
      {failed && (
        <p className={css.error} role="alert">
          {words.failed}
        </p>
      )}
      {phone ? (
        <PhoneCode security={serverSecurity} fresh={fresh} onOpen={onOpen} />
      ) : (
        (fresh || have.phone) && (
          <button type="button" className={css.second} onClick={() => setPhone(true)}>
            {words.phone}
          </button>
        )
      )}
      <button type="button" className={css.small} onClick={() => fetch("/api/studio/session", { method: "DELETE" }).then(() => location.reload())}>
        {words.other}
      </button>
    </main>
  );
}

function Door({ onOpen }: { onOpen: () => void }) {
  const { t } = useStudioWords();
  const id = useId();
  const [error, setError] = useState<"wrong" | "wait">();
  const [busy, setBusy] = useState(false);
  async function enter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("key") as HTMLInputElement;
    setBusy(true);
    const res = await fetch("/api/studio/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: field.value.trim() }) }).catch(() => undefined);
    setBusy(false);
    if (res?.ok) return onOpen();
    setError(res?.status === 429 ? "wait" : "wrong");
    field.select();
  }
  return (
    <main id="innehall" className={css.door}>
      <h1>{t.title}</h1>
      <p className="lead">{t.gate.text}</p>
      <form onSubmit={enter}>
        <div className={css.field}>
          <label htmlFor={id}>{t.gate.key}</label>
          <input id={id} name="key" type="password" autoComplete="current-password" required aria-invalid={!!error} aria-describedby={error && `${id}-error`} onInput={() => setError(undefined)} />
          {error && (
            <p id={`${id}-error`} className={css.error} role="alert">
              {t.gate[error]}
            </p>
          )}
        </div>
        <button type="submit" className="action" disabled={busy}>
          {t.gate.enter}
        </button>
      </form>
    </main>
  );
}
