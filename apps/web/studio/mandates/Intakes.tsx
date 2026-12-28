"use client";
import { useRef, useState } from "react";
import { AREA_KEYS, areaOf, EMAIL, isPhone, newId, openHomes, type Application, type AreaKey, type Intake, type IntakeDraft, type Person } from "@ljuset/domain";
import { sellingTexts } from "@ljuset/i18n/selling";
import { MAP_AREA, PortalMap } from "@/components/PortalMap";
import { useStudio, useStudioWords } from "../context";
import { Choice, Field, WaitForYes } from "../people/common";
import css from "../Studio.module.css";
import own from "./Mandates.module.css";

/** Filled in from a request for a valuation or from a client's card, and emptied when it has been used. */
let request: { application?: Application; person?: Person } | undefined;
export const presentTo = (from: NonNullable<typeof request>) => void (request = from);

export function useIntakeState() {
  const { m, format } = useStudioWords();
  const on = (iso: string) => format.date(new Date(iso));
  return (i: Intake) => (i.outcome ? m.intake.state[i.outcome] : i.openedAt ? m.intake.state.opened(on(i.openedAt)) : i.sentAt ? m.intake.state.sent(on(i.sentAt)) : m.intake.state.draft);
}

/** Every presentation Adam has made, the latest first. */
export function IntakeList({ of }: { of?: string }) {
  const { circle, href } = useStudio();
  const state = useIntakeState();
  const all = circle.intakes.filter((i) => !of || i.personId === of).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!all.length) return null;
  return (
    <ul>
      {all.map((i) => (
        <li key={i.id}>
          <a href={href(`intag-${i.id}`)}>
            <strong>{i.address}</strong>
            <span className="soft">{circle.people.find((p) => p.id === i.personId)?.name}</span>
            <span className="soft">{state(i)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Every presentation, and the way to a new one. */
export function IntakeRoom() {
  const { circle, href } = useStudio();
  const { p, m } = useStudioWords();
  return (
    <>
      <p className={css.up}>
        <a href={href("kunder")} className="quiet">
          {p.card.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{m.intake.title}</h1>
      <p className="lead">{m.intake.lead}</p>
      <p>
        <a href={href("intag-nytt")} className="action">
          {m.intake.create}
        </a>
      </p>
      {circle.intakes.length ? (
        <section className={css.people}>
          <h2>{m.intake.list}</h2>
          <IntakeList />
        </section>
      ) : (
        <p className="soft">{m.intake.none}</p>
      )}
    </>
  );
}

/** Where the building stands. One press on the map is enough. */
export function Pin({ at, label, onChange }: { at?: { lat: number; lng: number }; label: string; onChange: (at?: { lat: number; lng: number }) => void }) {
  const { m, t } = useStudioWords();
  const [outside, setOutside] = useState(false);
  const w = m.intake;
  return (
    <div className={own.pin}>
      <h3>{w.pin}</h3>
      <p className="soft">{w.pinText}</p>
      <PortalMap
        points={at ? [{ id: "home", label, ...at }] : []}
        active={at ? "home" : undefined}
        interactive
        flat
        onPick={(lat, lng) => {
          const [west, south, east, north] = MAP_AREA;
          const fits = lat >= south && lat <= north && lng >= west && lng <= east;
          setOutside(!fits);
          if (fits) onChange({ lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 });
        }}
        className={css.map}
      />
      {outside && (
        <p className={css.error} role="alert">
          {t.home.map.outside}
        </p>
      )}
      {at && (
        <button type="button" className={css.small} onClick={() => onChange(undefined)}>
          {w.pinRemove}
        </button>
      )}
    </div>
  );
}

/** Who it is for and where they live. The rest is filled in, so that there is something to send at once. */
export function NewIntake() {
  const { circle, library, act, busy, href } = useStudio();
  const { p, m, say, locale } = useStudioWords();
  const w = m.intake;
  const form = useRef<HTMLFormElement>(null);
  const [from] = useState(() => {
    const kept = request;
    request = undefined;
    return kept;
  });
  const a = from?.application;
  const people = circle.people.filter((x) => x.state === "active" && !x.roles.some((r) => r === "owner" || r === "assistant")).sort((x, y) => x.name.localeCompare(y.name, "sv"));
  const book = from?.person && circle.books.find((b) => b.personId === from.person!.id);
  const [told, setTold] = useState({
    person: from?.person?.id ?? "",
    name: a?.name ?? "",
    email: a && !isPhone(a.contact) ? a.contact : "",
    phone: a && isPhone(a.contact) ? a.contact : "",
    language: locale as "sv" | "en",
    address: book?.address ?? "",
    area: (book?.area ?? "") as AreaKey | "",
  });
  const [position, setPosition] = useState<{ lat: number; lng: number }>();
  const [wrong, setWrong] = useState<{ name?: string; email?: string; phone?: string; address?: string }>({});
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));

  async function start(e: React.FormEvent) {
    e.preventDefault();
    const [name, email, phone, address] = [told.name.trim(), told.email.trim(), told.phone.trim(), told.address.trim()];
    const bad = {
      ...(!told.person && !name ? { name: w.wrong.name } : {}),
      ...(!told.person && ((email && !EMAIL.test(email)) || (!email && !phone)) ? { email: w.wrong.contact } : {}),
      ...(!told.person && phone && !isPhone(phone) ? { phone: p.invite.wrong.phone } : {}),
      ...(address ? {} : { address: w.wrong.address }),
    };
    setWrong(bad);
    if (Object.keys(bad).length) return void requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    const example = openHomes(library)[0]?.id;
    const approved = (library.profile?.quotes ?? []).filter((q) => q.consentAt).map((q) => q.id);
    const intake: IntakeDraft = {
      id: newId(),
      personId: told.person || newId(),
      address,
      ...(told.area ? { area: told.area } : {}),
      ...(position ? { position } : {}),
      ...(book ? { ...(book.rooms ? { rooms: book.rooms } : {}), ...(book.livingArea ? { livingArea: book.livingArea } : {}), ...(book.builtYear ? { builtYear: book.builtYear } : {}) } : {}),
      ideas: [],
      // The words follow the language the client reads.
      steps: sellingTexts(told.person ? (people.find((x) => x.id === told.person)?.language ?? "sv") : told.language).steps.intake.map((what) => ({ what })),
      quotes: approved.slice(0, 12),
      ...(example ? { example } : {}),
      without: [],
    };
    const ok = await act({ do: "intake", intake, ...(told.person ? {} : { contact: { name, ...(email ? { email } : {}), ...(phone ? { phone } : {}), language: told.language } }) }, ...(a ? [{ do: "application" as const, id: a.id, handled: true }] : []));
    if (ok) location.hash = href(`intag-${intake.id}`);
  }
  return (
    <>
      <p className={css.up}>
        <a href={href("intag")} className="quiet">
          {w.title}
        </a>
      </p>
      <h1 tabIndex={-1}>{w.create}</h1>
      <WaitForYes />
      <form ref={form} className={css.sheetForm} onSubmit={start} noValidate>
        <h2>{w.who}</h2>
        {people.length > 0 && !a && <Choice label={w.known} value={told.person} options={[["", w.someone], ...people.map((x) => [x.id, x.name] as const)]} onChange={(person) => change({ person })} />}
        {!told.person && (
          <div className={css.facts}>
            <Field label={p.invite.name} value={told.name} max={120} error={wrong.name} onChange={(name) => change({ name })} />
            <Field label={p.invite.email} type="email" value={told.email} max={200} error={wrong.email} onChange={(email) => change({ email })} />
            <Field label={p.invite.phone} type="tel" value={told.phone} max={40} error={wrong.phone} onChange={(phone) => change({ phone })} />
            <Choice label={p.invite.language} value={told.language} options={[["sv", "Svenska"], ["en", "English"]]} onChange={(v) => change({ language: v as "sv" | "en" })} />
          </div>
        )}
        {a?.message && <p className={css.said}>{a.message}</p>}
        <h2>{w.home}</h2>
        <div className={css.facts}>
          <Field label={w.address} value={told.address} max={160} error={wrong.address} onChange={(address) => change({ address, ...(told.area ? {} : { area: areaOf(address.split(",").at(-1)?.trim()) ?? "" }) })} />
          <Choice label={w.area} value={told.area} options={[["", w.areaOther], ...AREA_KEYS.map((k) => [k, say.agentPage.areaNames[k]] as const)]} onChange={(area) => change({ area: area as AreaKey | "" })} />
        </div>
        <Pin at={position} label={told.address} onChange={setPosition} />
        <p className="soft">{w.startNote}</p>
        <button type="submit" className="action" disabled={busy}>
          {w.start}
        </button>
      </form>
    </>
  );
}
