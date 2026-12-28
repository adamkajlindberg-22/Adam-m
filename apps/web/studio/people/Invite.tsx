"use client";
import { useRef, useState } from "react";
import { EMAIL, hashCode, isOwner, isPhone, KEY_DAYS, newCode, newId, STAFF_PARTS, type Application, type StaffPart } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import { Choice, Field, Share, Tick, useHomes, WaitForYes } from "./common";
import css from "../Studio.module.css";

type Role = "member" | "seller" | "viewing" | "assistant";
/** Filled in from a request, and emptied when it has been used. */
let request: Application | undefined;
export const inviteFrom = (a: Application) => void (request = a);

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

export function Invite() {
  const { act, busy, href, me } = useStudio();
  const { p, locale } = useStudioWords();
  const homes = useHomes();
  const words = p.invite;
  const form = useRef<HTMLFormElement>(null);
  const [from] = useState(() => {
    const a = request;
    request = undefined;
    return a;
  });
  const blank = { name: from?.name ?? "", email: from && !isPhone(from.contact) ? from.contact : "", phone: from && isPhone(from.contact) ? from.contact : "", language: locale as "sv" | "en", role: "member" as Role, home: "", homes: [] as string[], greeting: "", parts: [] as StaffPart[] };
  const [told, setTold] = useState(blank);
  const [wrong, setWrong] = useState<{ name?: string; email?: string; phone?: string; home?: string }>({});
  const [made, setMade] = useState<{ id: string; name: string; email?: string; phone?: string; language: "sv" | "en"; code: string; until: string }>();
  const title = useRef<HTMLHeadingElement>(null);
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));
  const flip = <T,>(list: T[], one: T) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);

  async function make(e: React.FormEvent) {
    e.preventDefault();
    const [name, email, phone] = [told.name.trim(), told.email.trim(), told.phone.trim()];
    const bad = {
      ...(name ? {} : { name: words.wrong.name }),
      ...(email && !EMAIL.test(email) ? { email: words.wrong.email } : {}),
      ...(phone && !isPhone(phone) ? { phone: words.wrong.phone } : {}),
      ...((told.role === "seller" || told.role === "viewing") && !told.home ? { home: words.homeNeeded } : {}),
    };
    setWrong(bad);
    if (Object.keys(bad).length) return void requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    // The code is made here and only its fingerprint is sent, so nobody can read it afterwards.
    const code = newCode();
    const id = newId();
    const contact = { name, ...(email ? { email } : {}), ...(phone ? { phone } : {}), language: told.language };
    const ok = await act(
      {
        do: "invite",
        id,
        contact,
        role: told.role,
        homes: told.role === "member" ? told.homes : [],
        ...(told.role === "seller" || told.role === "viewing" ? { home: told.home } : {}),
        ...(told.role === "assistant" ? { parts: told.parts } : {}),
        ...(told.greeting.trim() ? { greeting: told.greeting.trim() } : {}),
        key: { id: newId(), hash: await hashCode(code) },
      },
      ...(from ? [{ do: "application" as const, id: from.id, handled: true }] : []),
    );
    if (!ok) return;
    setMade({ id, ...contact, code, until: inDays(KEY_DAYS) });
    requestAnimationFrame(() => (scrollTo(0, 0), title.current?.focus({ preventScroll: true })));
  }

  if (made) {
    return (
      <>
        <h1 ref={title} tabIndex={-1}>
          {p.share.ready(made.name)}
        </h1>
        <Share person={made} code={made.code} until={made.until} />
        <p className={css.choices}>
          <a href={href(`kund-${made.id}`)} className="quiet">
            {p.share.card(made.name)}
          </a>
          <button type="button" className={css.small} onClick={() => (setMade(undefined), setTold({ ...blank, name: "", email: "", phone: "" }))}>
            {p.share.another}
          </button>
        </p>
      </>
    );
  }
  const roles: Role[] = ["member", "seller", "viewing", ...(isOwner(me) ? (["assistant"] as const) : [])];
  return (
    <>
      <p className={css.up}>
        <a href={href("kunder")} className="quiet">
          {p.card.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{words.title}</h1>
      <WaitForYes />
      <form ref={form} className={css.sheetForm} onSubmit={make} noValidate>
        <div className={css.facts}>
          <Field label={words.name} value={told.name} max={120} error={wrong.name} onChange={(name) => change({ name })} />
          <Field label={words.email} type="email" value={told.email} max={200} error={wrong.email} hint={words.contactHint} onChange={(email) => change({ email })} />
          <Field label={words.phone} type="tel" value={told.phone} max={40} error={wrong.phone} onChange={(phone) => change({ phone })} />
          <Choice label={words.language} value={told.language} options={[["sv", "Svenska"], ["en", "English"]]} onChange={(v) => change({ language: v as "sv" | "en" })} />
        </div>
        <fieldset className={css.options}>
          <legend>{words.as}</legend>
          {roles.map((r) => (
            <label key={r}>
              <input type="radio" name="role" checked={told.role === r} onChange={() => change({ role: r })} />
              <span>
                {p.roles[r]}
                <small>{p.roleHelp[r]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {(told.role === "seller" || told.role === "viewing") && (
          <Choice label={words.home} value={told.home} error={wrong.home} options={[["", p.card.choose], ...homes.all.map((r) => [r.stored.listing.id, r.home.address] as const)]} onChange={(home) => change({ home })} />
        )}
        {told.role === "member" && homes.all.length > 0 && (
          <fieldset className={css.options}>
            <legend>{words.room}</legend>
            {homes.all
              .filter((r) => r.state === "open")
              .map((r) => (
                <Tick key={r.stored.listing.id} label={r.home.address} on={told.homes.includes(r.stored.listing.id)} onChange={() => change({ homes: flip(told.homes, r.stored.listing.id) })} />
              ))}
          </fieldset>
        )}
        {told.role === "assistant" && (
          <fieldset className={css.options}>
            <legend>{words.can}</legend>
            {STAFF_PARTS.map((x) => (
              <Tick key={x} label={p.parts[x]} on={told.parts.includes(x)} onChange={() => change({ parts: flip(told.parts, x) })} />
            ))}
          </fieldset>
        )}
        <Field label={words.greeting} rows={3} value={told.greeting} hint={words.greetingHint} onChange={(greeting) => change({ greeting })} />
        <button type="submit" className="action" disabled={busy}>
          {words.make}
        </button>
      </form>
    </>
  );
}
