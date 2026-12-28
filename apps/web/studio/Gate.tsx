"use client";
import { useId, useState, useSyncExternalStore } from "react";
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

/** The Studio on the portal's own server, behind its key. */
export function StudioGate({ open }: { open: boolean }) {
  const [inside, setInside] = useState(open);
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "");
  return inside ? <Studio gateway={serverGateway} view={hash === "start" ? "" : hash} href={href} here={routes.studio} /> : <Door onOpen={() => setInside(true)} />;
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
