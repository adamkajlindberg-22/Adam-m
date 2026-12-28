"use client";
import { useEffect, useState } from "react";
import type { Passkey, PasskeyGateway } from "./gateway";
import { useClientWords } from "./words";
import css from "./Client.module.css";

/** The passkeys of whoever is signed in, client or staff. */
export function Passkeys({ passkeys, onAdded }: { passkeys: PasskeyGateway; onAdded?: () => void }) {
  const { t, format } = useClientWords();
  const words = t.account;
  const [list, setList] = useState<Passkey[]>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => void passkeys.list().then(setList, () => setList([])), [passkeys]);
  async function change(work: () => Promise<Passkey[]>, added?: () => void) {
    setBusy(true);
    setFailed(false);
    try {
      setList(await work());
      added?.();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }
  return (
    <div className={css.passkeys}>
      {!!list?.length && (
        <ul className={css.lines}>
          {list.map((k) => (
            <li key={k.id}>
              <span>
                {k.name} <span className="soft">{k.createdAt && words.passkeyAdded(format.date(new Date(k.createdAt)))}</span>
              </span>
              <button type="button" className={css.small} disabled={busy} onClick={() => change(() => passkeys.remove(k.id))}>
                {words.remove}
                <span className="sr">: {k.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={css.second} disabled={busy} onClick={() => change(() => passkeys.add(), onAdded)}>
        {words.addPasskey}
      </button>
      {failed && (
        <p className={css.error} role="alert">
          {words.passkeyFailed}
        </p>
      )}
    </div>
  );
}
