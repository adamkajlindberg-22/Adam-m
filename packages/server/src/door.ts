import { randomBytes } from "node:crypto";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON } from "@simplewebauthn/server";
import { applyLead, emptyCircle, hashCode, InputError, isCode, newCode, newId, openKey, tryKey, type Door, type Guest, type Lead, type Role, type StaffPart, type Visit } from "@ljuset/domain";
import type { Db, Query } from "./db";
import { loadForDoor, saveCircle } from "./people";
import { decrypt, encrypt, matchTotp, newTotpSecret } from "./secrets";

/** Everything that happens before someone is signed in, in the one role that may do it. */

const MINUTE = 60_000;
const CLIENT_DAYS = 60;
/** The Studio locks itself when it has been left alone, and always after a working day. */
export const STAFF_IDLE_MINUTES = 30;
export const STAFF_HOURS = 8;
const LINK_MINUTES = 15;

export interface Session {
  id: string;
  personId: string;
  name: string;
  /** 2 when a passkey or a code from the phone has been shown. The Studio asks for that. */
  level: 1 | 2;
  roles: Role[];
  parts: StaffPart[];
}
export const worksHere = (s?: Pick<Session, "roles">) => !!s?.roles.some((r) => r === "owner" || r === "assistant");

/* ---- Too many tries ---- */

/** Counts a try. True when there have been too many of them lately. */
export async function tooMany(q: Query, bucket: string, most: number, minutes: number): Promise<boolean> {
  await q("delete from portal.attempts where at < now() - interval '1 day'");
  const [row] = await q<{ n: number }>("select count(*)::int as n from portal.attempts where bucket = $1 and at > now() - make_interval(mins => $2::int)", [bucket, minutes]);
  if (row!.n >= most) return true;
  await q("insert into portal.attempts (bucket) values ($1)", [bucket]);
  return false;
}
const forgive = (q: Query, bucket: string) => q("delete from portal.attempts where bucket = $1", [bucket]);

/* ---- Sessions ---- */

export async function startSession(q: Query, personId: string, level: 1 | 2, device?: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const [who] = await q<{ staff: boolean }>("select portal.works_here($1) as staff", [personId]);
  await q("delete from portal.sessions where expires_at < now()");
  await q("insert into portal.sessions (id, user_id, level, device, expires_at) values ($1, $2, $3::int, $4, now() + make_interval(mins => $5::int))", [await hashCode(token), personId, level, device ?? null, who!.staff ? STAFF_HOURS * 60 : CLIENT_DAYS * 24 * 60]);
  await q("update portal.users set seen_at = now() where id = $1", [personId]);
  await q("select portal.note($1, 'sessions', $2)", [`sign in ${level}`, personId]);
  return token;
}

export const readSession = (db: Db, token: string): Promise<Session | undefined> =>
  db.as("portal_door", async (q) => {
    const [row] = await q<Session & { stale: boolean }>(
      `select s.id, s.user_id as "personId", u.name, s.level, s.seen_at < now() - interval '1 minute' as stale,
         (select coalesce(jsonb_agg(r.role), '[]') from portal.roles r where r.user_id = u.id) as roles,
         (select coalesce(jsonb_agg(p), '[]') from portal.roles r, unnest(r.parts) p where r.user_id = u.id) as parts
       from portal.sessions s join portal.users u on u.id = s.user_id
       where s.id = $1 and s.expires_at > now() and u.state = 'active' and (not portal.works_here(u.id) or s.seen_at > now() - make_interval(mins => $2::int))`,
      [await hashCode(token), STAFF_IDLE_MINUTES],
    );
    if (!row) return undefined;
    const { stale, ...session } = row;
    // A client who comes back stays signed in. Whoever works here signs in again the next day.
    if (stale) {
      await q("update portal.sessions set seen_at = now(), expires_at = case when $2::boolean then expires_at else now() + make_interval(days => $3::int) end where id = $1", [row.id, worksHere(row), CLIENT_DAYS]);
      await q("update portal.users set seen_at = now() where id = $1", [row.personId]);
    }
    return session;
  });
export const endSession = (db: Db, id: string) => db.as("portal_door", async (q) => void (await q("delete from portal.sessions where id = $1", [id])));
export const endOtherSessions = (db: Db, s: Session) => db.as("portal_door", async (q) => void (await q("delete from portal.sessions where user_id = $1 and id <> $2", [s.personId, s.id])));
const raise = (q: Query, sessionId: string) => q("update portal.sessions set level = 2 where id = $1", [sessionId]);

/* ---- The phones of whoever is signed in ---- */

export const PLATFORMS = ["ios", "android"] as const;
export interface Phone {
  token: string;
  platform: (typeof PLATFORMS)[number];
}
export function readPhone(body: unknown): Phone {
  const { token, platform } = (body ?? {}) as Partial<Phone>;
  if (platform !== "ios" && platform !== "android") throw new InputError("platform");
  if (typeof token !== "string" || !(platform === "ios" ? /^[0-9a-f]{64,200}$/i : /^[\w:.-]{32,4096}$/).test(token)) throw new InputError("token");
  return { token, platform };
}
/** The phone this session lives in. Someone else who signs in on it takes it over. */
export const keepPhone = (db: Db, s: Session, { token, platform }: Phone): Promise<void> =>
  db.as("portal_door", async (q) => {
    await q("delete from portal.devices where session_id = $1 and token <> $2", [s.id, token]);
    await q("insert into portal.devices (token, user_id, session_id, platform) values ($1, $2, $3, $4) on conflict (token) do update set user_id = excluded.user_id, session_id = excluded.session_id, platform = excluded.platform, seen_at = now()", [token, s.personId, s.id, platform]);
  });
export const dropPhone = (db: Db, s: Session): Promise<void> => db.as("portal_door", async (q) => void (await q("delete from portal.devices where session_id = $1", [s.id])));

/* ---- Keys ---- */

export interface Peek {
  door: Door;
  kind?: "personal" | "viewing" | "signin";
  name?: string;
  greeting?: string;
  opens?: "presentation";
  listingId?: string;
}
/** What stands behind a code, without using it up. A mail program that opens every link does no harm. */
export async function peekKey(db: Db, code: string, signedIn?: string): Promise<Peek> {
  if (!isCode(code)) return { door: "unknown" };
  const hash = await hashCode(code);
  return db.as("portal_door", async (q) => {
    const circle = await loadForDoor(q, hash, signedIn);
    const key = circle.keys[0];
    const door = tryKey(circle, key, new Date().toISOString(), signedIn);
    if (!key || door === "unknown") return { door: "unknown" };
    const name = circle.people.find((p) => p.id === (key.personId ?? signedIn))?.name;
    return { door, kind: key.kind, ...(name && door === "open" ? { name } : {}), ...(key.greeting && door === "open" ? { greeting: key.greeting } : {}), ...(key.opens && door === "open" ? { opens: key.opens } : {}), ...(key.listingId ? { listingId: key.listingId } : {}) };
  });
}

export type Opened = { status: "open"; token?: string; personId: string; visit?: Visit } | { status: Exclude<Door, "open"> | "wait" };
/** Uses a key and signs its owner in. `signedIn` keeps the session it has. */
export async function useKey(db: Db, code: string, from: string, options: { signedIn?: string; guest?: Guest; device?: string } = {}): Promise<Opened> {
  if (!isCode(code)) return { status: "unknown" };
  const hash = await hashCode(code);
  const { signedIn, guest, device } = options;
  return db.as("portal_door", async (q) => {
    // A whole viewing can stand behind the same address, so this only stops a machine.
    if (await tooMany(q, `key ${from}`, 120, 10)) return { status: "wait" };
    await q("select pg_advisory_xact_lock(hashtext($1))", [hash]);
    const before = await loadForDoor(q, hash, signedIn);
    const key = before.keys[0];
    const at = new Date().toISOString();
    const door = tryKey(before, key, at, signedIn);
    if (!key || (door !== "open" && !(door === "ask-name" && guest))) return { status: door === "open" ? "unknown" : door };
    const { circle, personId, visit } = openKey(before, key, at, signedIn, guest);
    await saveCircle(q, before, circle);
    return { status: "open", personId, visit, ...(personId === signedIn ? {} : { token: await startSession(q, personId, 1, device) }) };
  });
}

/**
 * Asks for a sign-in link. The answer is the same whether anyone has the address or not, so the door never tells
 * who Adam's clients are.
 */
export async function askForLink(db: Db, email: string, from: string): Promise<"sent" | "wait"> {
  const code = newCode();
  const hash = await hashCode(code);
  return db.as("portal_door", async (q) => {
    if ((await tooMany(q, `link ${from}`, 20, 10)) || (await tooMany(q, `link to ${email}`, 5, 15))) return "wait";
    // Someone who has only written an address at a viewing never comes before a client Adam has invited.
    const [p] = await q<{ id: string; email: string }>(
      `select u.id, u.email from portal.users u where u.email = $1 and u.state = 'active'
       order by exists (select from portal.roles r where r.user_id = u.id and r.role <> 'viewing') desc, u.created_at limit 1`,
      [email.toLowerCase()],
    );
    if (!p) return "sent";
    await q("insert into portal.invitations (id, kind, user_id, code_hash, expires_at) values ($1, 'signin', $2, $3, now() + make_interval(mins => $4::int))", [newId(), p.id, hash, LINK_MINUTES]);
    await q("insert into portal.messages (id, user_id, kind, message) values ($1, $2, 'signin', $3::text::jsonb)", [newId(), p.id, JSON.stringify({ channel: "email", to: p.email, text: code })]);
    return "sent";
  });
}

export const sendForm = (db: Db, lead: Lead, from: string): Promise<"delivered" | "wait"> =>
  db.as("portal_door", async (q) => {
    if (await tooMany(q, `form ${from}`, 10, 10)) return "wait";
    const nothing = emptyCircle();
    await saveCircle(q, nothing, applyLead(nothing, lead, new Date().toISOString()));
    return "delivered";
  });

/** One more opening of a home's page. Nothing is kept about who it was. */
export const countView = (db: Db, listingId: string, from: string, me?: string): Promise<void> =>
  db.as("portal_door", async (q) => {
    if (!(await tooMany(q, `view ${from}`, 60, 10))) await q("select portal.count_view($1)", [listingId]);
  }, me);

/* ---- Adam's own key, for the very first time and together with a code from the phone after that ---- */

export const openWithStudioKey = (db: Db, right: boolean, from: string, device?: string): Promise<{ status: "open"; token: string } | { status: "wrong" | "wait" }> =>
  db.as("portal_door", async (q) => {
    const bucket = `studio ${from}`;
    if (await tooMany(q, bucket, 10, 10)) return { status: "wait" };
    if (!right) return { status: "wrong" };
    await forgive(q, bucket);
    return { status: "open", token: await startSession(q, "adam", 1, device) };
  });

export interface Factors {
  passkeys: { id: string; name: string; createdAt: string; usedAt?: string }[];
  phone: boolean;
}
export const factorsOf = (db: Db, personId: string): Promise<Factors> =>
  db.as("portal_door", async (q) => ({
    passkeys: await q(`select id, name, portal.iso(created_at) as "createdAt", portal.iso(used_at) as "usedAt" from portal.passkeys where user_id = $1 order by created_at`, [personId]),
    phone: (await q("select 1 as one from portal.second_factors where user_id = $1 and confirmed_at is not null", [personId])).length > 0,
  }));
const hasFactor = async (q: Query, personId: string) => (await q("select 1 as one from portal.passkeys where user_id = $1 union all select 1 from portal.second_factors where user_id = $1 and confirmed_at is not null", [personId])).length > 0;
/** Adding a way in asks for one of those there already are. Only the first one is free. */
const mayAdd = async (q: Query, s: Session) => s.level === 2 || !(await hasFactor(q, s.personId));

/** Starts over with a new secret for the app on the phone. It counts for nothing until a code from it has been shown. */
export const beginPhone = (db: Db, s: Session, secret: string): Promise<string | undefined> =>
  db.as("portal_door", async (q) => {
    if (!(await mayAdd(q, s))) return undefined;
    const fresh = newTotpSecret();
    const [row] = await q("insert into portal.second_factors (user_id, secret) values ($1, $2) on conflict (user_id) do update set secret = excluded.secret, last_step = 0 where portal.second_factors.confirmed_at is null returning 1 as one", [s.personId, encrypt(secret, fresh)]);
    return row && fresh;
  });
export const showPhoneCode = (db: Db, s: Session, secret: string, code: string): Promise<"open" | "wrong" | "wait"> =>
  db.as("portal_door", async (q) => {
    const bucket = `code ${s.personId}`;
    if (await tooMany(q, bucket, 6, 10)) return "wait";
    const [row] = await q<{ secret: string; last_step: string | number; confirmed: boolean }>("select secret, last_step, confirmed_at is not null as confirmed from portal.second_factors where user_id = $1 for update", [s.personId]);
    if (!row || (!row.confirmed && !(await mayAdd(q, s)))) return "wrong";
    const step = matchTotp(decrypt(secret, row.secret), code, Number(row.last_step));
    if (step === undefined) return "wrong";
    await q("update portal.second_factors set last_step = $2::bigint, confirmed_at = coalesce(confirmed_at, now()) where user_id = $1", [s.personId, step]);
    await forgive(q, bucket);
    await raise(q, s.id);
    return "open";
  });

/* ---- Passkeys ---- */

/** Where the site lives, as the browser says it. A passkey works there and nowhere else. */
export interface Site {
  origin: string;
  id: string;
  /** How the Android app says who it is. The iPhone app answers with the site's own origin. */
  apps?: string[];
}
const origins = (site: Site) => [site.origin, ...(site.apps ?? [])];
const keepChallenge = async (q: Query, challenge: string, personId?: string) => {
  const id = randomBytes(24).toString("base64url");
  await q("delete from portal.challenges where expires_at < now()");
  await q("insert into portal.challenges (id, challenge, user_id, expires_at) values ($1, $2, $3, now() + interval '5 minutes')", [id, challenge, personId ?? null]);
  return id;
};
/** Each challenge answers for one try. */
const takeChallenge = async (q: Query, id: string, personId?: string) =>
  (await q<{ challenge: string }>("delete from portal.challenges where id = $1 and expires_at > now() and user_id is not distinct from $2 returning challenge", [id, personId ?? null]))[0]?.challenge;

export const beginPasskey = (db: Db, s: Session, site: Site, title: string) =>
  db.as("portal_door", async (q) => {
    if (!(await mayAdd(q, s))) return undefined;
    const known = await q<{ id: string; transports: string[] }>("select id, transports from portal.passkeys where user_id = $1", [s.personId]);
    const options = await generateRegistrationOptions({
      rpName: title,
      rpID: site.id,
      userName: s.name,
      userDisplayName: s.name,
      userID: new TextEncoder().encode(s.personId),
      attestationType: "none",
      excludeCredentials: known as never,
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    return { options, challenge: await keepChallenge(q, options.challenge, s.personId) };
  });
export const addPasskey = (db: Db, s: Session, site: Site, challenge: string, response: RegistrationResponseJSON, name: string): Promise<boolean> =>
  db.as("portal_door", async (q) => {
    const expectedChallenge = await takeChallenge(q, challenge, s.personId);
    if (!expectedChallenge || !(await mayAdd(q, s))) return false;
    const { verified, registrationInfo } = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origins(site), expectedRPID: site.id, requireUserVerification: true });
    if (!verified) return false;
    const { credential } = registrationInfo;
    await q("insert into portal.passkeys (id, user_id, public_key, counter, transports, name) values ($1, $2, $3, $4::bigint, array(select jsonb_array_elements_text($5::text::jsonb)), $6)", [
      credential.id, s.personId, Buffer.from(credential.publicKey).toString("base64url"), credential.counter, JSON.stringify(credential.transports ?? []), name,
    ]);
    // The device has just checked who holds it.
    await raise(q, s.id);
    return true;
  });
export const removePasskey = (db: Db, s: Session, id: string): Promise<boolean> =>
  db.as("portal_door", async (q) => {
    if (worksHere(s) && s.level < 2) return false;
    const { length } = await q("select 1 as one from portal.passkeys where user_id = $1 union all select 1 from portal.second_factors where user_id = $1 and confirmed_at is not null", [s.personId]);
    // The Studio is never left with no second way in.
    if (worksHere(s) && length < 2) return false;
    return (await q("delete from portal.passkeys where id = $1 and user_id = $2 returning 1 as one", [id, s.personId])).length > 0;
  });

export const beginSignIn = (db: Db, site: Site) =>
  db.as("portal_door", async (q) => {
    const options = await generateAuthenticationOptions({ rpID: site.id, userVerification: "required" });
    return { options, challenge: await keepChallenge(q, options.challenge) };
  });
export const signInWithPasskey = (db: Db, site: Site, challenge: string, response: AuthenticationResponseJSON, from: string, device?: string): Promise<{ token: string; personId: string } | undefined> =>
  db.as("portal_door", async (q) => {
    const expectedChallenge = await takeChallenge(q, challenge);
    if (!expectedChallenge || (await tooMany(q, `passkey ${from}`, 60, 10))) return undefined;
    const [known] = await q<{ user_id: string; public_key: string; counter: string | number; transports: string[] }>(
      "select k.user_id, k.public_key, k.counter, k.transports from portal.passkeys k join portal.users u on u.id = k.user_id where k.id = $1 and u.state = 'active'",
      [String(response?.id)],
    );
    if (!known) return undefined;
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origins(site),
      expectedRPID: site.id,
      requireUserVerification: true,
      credential: { id: response.id, publicKey: new Uint8Array(Buffer.from(known.public_key, "base64url")), counter: Number(known.counter), transports: known.transports as never },
    });
    if (!verified) return undefined;
    await q("update portal.passkeys set counter = $2::bigint, used_at = now() where id = $1", [response.id, authenticationInfo.newCounter]);
    return { personId: known.user_id, token: await startSession(q, known.user_id, 2, device) };
  });

/** For whoever runs the server, when Adam has lost both his phone and his passkeys. */
export const resetFactors = (db: Db, personId: string) =>
  db.as("portal_door", async (q) => {
    for (const table of ["passkeys", "second_factors", "sessions"]) await q(`delete from portal.${table} where user_id = $1`, [personId]);
  });
