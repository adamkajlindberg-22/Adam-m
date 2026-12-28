"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { CHANNELS, isPhone, NOTICES, type AgentView, type Notices } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { localize, routes as base } from "@/lib/routes";
import type { PasskeyGateway } from "./gateway";
import { useMe } from "./me";
import { Passkeys } from "./Passkeys";
import { useClientWords } from "./words";
import css from "./Client.module.css";

export function AccountView({ agent, syncedAt }: { agent?: AgentView; syncedAt?: string }) {
  const { t, routes, locale } = useClientWords();
  const { person, circle, gateway, send, busy, error, run } = useMe();
  const id = useId();
  const words = t.account;
  const channels = CHANNELS.filter((c) => c !== "push" || person?.app);
  const [told, setTold] = useState(() => ({ name: person?.name ?? "", email: person?.email ?? "", phone: person?.phone ?? "", language: person?.language ?? locale, notices: person?.notices ?? ({} as Notices), marketing: !!person?.marketingAt }));
  const [wrong, setWrong] = useState<"name" | "email" | "phone">();
  const [saved, setSaved] = useState(false);
  if (!person) return null;
  const change = (next: Partial<typeof told>) => {
    setTold({ ...told, ...next });
    setWrong(undefined);
    setSaved(false);
  };
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const [name, email, phone] = [told.name.trim(), told.email.trim(), told.phone.trim()];
    const bad = !name ? "name" : email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? "email" : phone && !isPhone(phone) ? "phone" : undefined;
    setWrong(bad);
    if (bad) return e.currentTarget.querySelector<HTMLInputElement>(`[name="${bad}"]`)?.focus();
    const ok = await send({ do: "settings", name, ...(email ? { email } : {}), ...(phone ? { phone } : {}), language: told.language, notices: told.notices, marketing: told.marketing });
    setSaved(ok);
    // The pages follow the language of the account at once.
    if (ok && told.language !== locale) gateway.go(localize(told.language, base.account));
  }
  const field = (name: "name" | "email" | "phone", type: string, autoComplete: string) => (
    <div className={css.field}>
      <label htmlFor={`${id}-${name}`}>{words[name]}</label>
      <input id={`${id}-${name}`} name={name} type={type} autoComplete={autoComplete} value={told[name]} aria-invalid={wrong === name} aria-describedby={wrong === name ? `${id}-${name}-error` : undefined} onChange={(e) => change({ [name]: e.target.value })} />
      {wrong === name && (
        <p id={`${id}-${name}-error`} className={css.error}>
          {words.wrong[name]}
        </p>
      )}
    </div>
  );
  return (
    <>
      <Header here={base.account} />
      <main id="innehall" className={css.room}>
        <div className={css.welcome}>
          <h1>{words.title}</h1>
          <p>
            <Link href={routes.room} className="quiet">
              {t.room.title(person.name.split(" ")[0]!)}
            </Link>
          </p>
        </div>
        <form onSubmit={save} noValidate className={css.account}>
          <section className={css.part}>
            <h2>{words.you}</h2>
            <div className={css.pair}>
              {field("name", "text", "name")}
              {field("email", "email", "email")}
              {field("phone", "tel", "tel")}
              <div className={css.field}>
                <label htmlFor={`${id}-language`}>{words.language}</label>
                <select id={`${id}-language`} value={told.language} onChange={(e) => change({ language: e.target.value as "sv" | "en" })}>
                  {(["sv", "en"] as const).map((l) => (
                    <option key={l} value={l}>
                      {words.languages[l]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
          <section className={css.part}>
            <h2>{words.notices}</h2>
            <p className="soft">{words.noticesText}</p>
            <table className={css.notices}>
              <thead>
                <tr>
                  <td />
                  {channels.map((c) => (
                    <th key={c} scope="col">
                      {words.channel[c]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {NOTICES.filter((n) => (n !== "sale" || person.homes.some((h) => h.as === "seller")) && (n !== "reminder" || circle.books.length > 0)).map((n) => (
                  <tr key={n}>
                    <th scope="row">{words.notice[n]}</th>
                    {channels.map((c) => (
                      <td key={c}>
                        <label>
                          <input type="checkbox" checked={told.notices[n]?.includes(c)} onChange={(e) => change({ notices: { ...told.notices, [n]: e.target.checked ? [...told.notices[n], c] : told.notices[n].filter((x) => x !== c) } })} />
                          <span className="sr">
                            {words.notice[n]}, {words.channel[c]}
                          </span>
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <label className={css.check}>
              <input type="checkbox" checked={told.marketing} onChange={(e) => change({ marketing: e.target.checked })} />
              <span>
                {words.marketing} <small>{words.marketingText}</small>
              </span>
            </label>
          </section>
          <p className={css.acts}>
            <button type="submit" className="action" disabled={busy}>
              {words.save}
            </button>
            <span role="status">{saved ? words.saved : ""}</span>
          </p>
          {error && (
            <p className={css.error} role="alert">
              {words.failed}
            </p>
          )}
        </form>

        <Talks />

        <section className={css.part}>
          <h2>{words.ways}</h2>
          {gateway.passkeys ? <Ways passkeys={gateway.passkeys} /> : <p className="soft">{words.linkOnly}</p>}
        </section>

        <section className={css.part}>
          <h2>{words.data}</h2>
          <div className={css.tight}>
            <button
              type="button"
              className={css.second}
              disabled={busy}
              onClick={() => run(() => gateway.exportAll())}
            >
              {words.export}
            </button>
            <p className="soft">{words.exportHint}</p>
          </div>
          <Remove seller={person.roles.includes("seller")} />
        </section>
        <p className={css.part}>
          <button type="button" className={css.second} disabled={busy} onClick={() => run(async () => (await gateway.leave(), gateway.go(routes.start)))}>
            {words.leave}
          </button>
        </p>
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
    </>
  );
}

/** Whether an AI may read the questions, and the talks so far. */
function Talks() {
  const { locale, routes } = useClientWords();
  const k = knowledgeTexts(locale).ask;
  const { person, circle, send, busy } = useMe();
  const [sure, setSure] = useState(false);
  const [gone, setGone] = useState(false);
  return (
    <section className={css.part}>
      <h2>{k.account}</h2>
      <label className={css.check}>
        <input type="checkbox" checked={!!person?.aiAt} disabled={busy} onChange={(e) => send({ do: "ai", yes: e.target.checked })} />
        <span>
          {k.consent.on} <small>{k.consent.text}</small>
        </span>
      </label>
      <p className="soft">{k.consent.onText}</p>
      {circle.talks.length > 0 ? (
        <>
          <p>
            {k.accountText}{" "}
            <Link href={routes.ask} className="quiet">
              {k.talk.old}
            </Link>
          </p>
          {sure ? (
            <div className={css.sure}>
              <p role="alert">{k.talk.sure}</p>
              <p className={css.acts}>
                <button type="button" className={css.second} disabled={busy} onClick={async () => (await send({ do: "forget-talk" })) && (setGone(true), setSure(false))}>
                  {k.talk.yes}
                </button>
                <button type="button" className={css.small} onClick={() => setSure(false)}>
                  {k.talk.no}
                </button>
              </p>
            </div>
          ) : (
            <button type="button" className={css.small} onClick={() => setSure(true)}>
              {k.removeAll}
            </button>
          )}
        </>
      ) : null}
      <p role="status">{gone && !circle.talks.length ? k.removedAll : ""}</p>
    </section>
  );
}

const never = () => () => {};
function Ways({ passkeys }: { passkeys: PasskeyGateway }) {
  const { t } = useClientWords();
  const possible = useSyncExternalStore(never, () => passkeys.possible(), () => true);
  return possible ? (
    <>
      <p className="soft">{t.account.waysText}</p>
      <Passkeys passkeys={passkeys} />
    </>
  ) : (
    <p className="soft">{t.account.noPasskey}</p>
  );
}

function Remove({ seller }: { seller: boolean }) {
  const { t, routes } = useClientWords();
  const { gateway, run, busy } = useMe();
  const [sure, setSure] = useState(false);
  const ask = useRef<HTMLParagraphElement>(null);
  useEffect(() => void (sure && ask.current?.focus()), [sure]);
  const words = t.account;
  if (!sure) {
    return (
      <button type="button" className={css.small} onClick={() => setSure(true)}>
        {words.delete}
      </button>
    );
  }
  return (
    <div className={css.sure}>
      <p ref={ask} tabIndex={-1}>
        {words.deleteText} {seller && words.deleteSeller}
      </p>
      <p className={css.acts}>
        <button type="button" className={css.second} disabled={busy} onClick={() => run(async () => (await gateway.removeAll(), gateway.go(routes.start)))}>
          {words.deleteYes}
        </button>
        <button type="button" className={css.small} onClick={() => setSure(false)}>
          {words.deleteNo}
        </button>
      </p>
    </div>
  );
}
