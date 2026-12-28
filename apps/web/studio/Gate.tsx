"use client";
import { lazy, Suspense, useId, useMemo, useState, useSyncExternalStore } from "react";
import { routes } from "@/lib/routes";
import { useStudioWords } from "./context";
import { serverGateway } from "./gateway";
import { Studio } from "./Studio";
import css from "./Studio.module.css";

const subscribe = (l: () => void) => {
  addEventListener("hashchange", l);
  return () => removeEventListener("hashchange", l);
};
const href = (view: string) => `#${view || "start"}`;

export type Step = "key" | "set-up" | "second" | "inside";
export type Have = { phone: boolean; passkey: boolean };

/** Only for whoever stands at it, which is seldom. */
const Second = lazy(() => import("./Second"));

/** The Studio on the portal's own server, behind two locks. */
export function StudioGate({ start, have, me }: { start: Step; have?: Have; me?: string }) {
  const [step, setStep] = useState(start);
  const gateway = useMemo(() => serverGateway(me ?? "adam"), [me]);
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "");
  if (step === "inside") return <Studio gateway={gateway} view={hash === "start" ? "" : hash} href={href} here={routes.studio} />;
  // Which second lock there is, is only told to whoever has opened the first.
  if (step === "key") return <Door onOpen={() => location.reload()} />;
  return (
    <Suspense>
      <Second fresh={step === "set-up"} have={have ?? { phone: false, passkey: false }} onOpen={() => setStep("inside")} />
    </Suspense>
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
