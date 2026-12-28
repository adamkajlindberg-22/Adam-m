"use client";
import { useState, useSyncExternalStore } from "react";
import { peopleTexts } from "@ljuset/i18n/people";
import { useStudioWords } from "./context";
import type { Have } from "./Gate";
import { serverSecurity } from "./gateway";
import { PhoneCode } from "./people/Security";
import css from "./Studio.module.css";

const never = () => () => {};
export default function Second({ fresh, have, onOpen }: { fresh: boolean; have: Have; onOpen: () => void }) {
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
