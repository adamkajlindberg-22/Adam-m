import {
  applyClient, applyStaff, dueToGo, emptyCircle, fits, InputError, lookIn, mayAskAbout, movedViewings, newId, noticesOf, openHomes, records, same, tell, textToAsk,
  type Circle, type ClientCommand, type ClientRoom, type Home, type Library, type Look, type Message, type OwnPicture, type Person, type Receipt, type StaffCommand, type Talk,
} from "@ljuset/domain";
import sharp from "sharp";
import type { Db, Query } from "./db";
import type { Files } from "./files";
import { loadLibrary } from "./library";

/* ---- Values with their type in the database. Always sent apart from the text. ---- */

class Cast {
  constructor(
    readonly value: unknown,
    readonly as: string,
  ) {}
}
const json = (v: unknown) => new Cast(JSON.stringify(v ?? {}), "$::text::jsonb");
const time = (v?: string) => new Cast(v ?? null, "$::timestamptz");
const day = (v?: string) => new Cast(v ?? null, "$::date");
const list = (v: string[]) => new Cast(JSON.stringify(v), "array(select jsonb_array_elements_text($::text::jsonb))");
type Row = Record<string, unknown>;

/** Writes one row: whole when it is new, and otherwise only the columns that differ. */
export async function write(q: Query, table: string, key: string, before: Row | undefined, after: Row) {
  const columns = Object.keys(after).filter((c) => !before || !same(before[c], after[c]));
  if (!columns.length) return;
  const values: unknown[] = [];
  const put = (v: unknown) => {
    const n = values.push(v instanceof Cast ? v.value : (v ?? null));
    return v instanceof Cast ? v.as.replace("$", `$${n}`) : `$${n}`;
  };
  if (!before) await q(`insert into portal.${table} (${columns.join(", ")}) values (${columns.map((c) => put(after[c])).join(", ")})`, values);
  else {
    const set = columns.map((c) => `${c} = ${put(after[c])}`).join(", ");
    // An update that a policy stops touches nothing and says nothing, so it is asked for.
    const done = await q(`update portal.${table} set ${set} where ${key} = ${put(after[key])} returning 1 as one`, values);
    if (!done.length) throw new Error(`permission denied for a row in ${table}`);
  }
}

/* ---- Reading ---- */

const peopleSql = (where = "true") => `(select coalesce(jsonb_agg(jsonb_strip_nulls('{"language":"sv"}'::jsonb || u.data || jsonb_build_object(
    'id', u.id, 'name', u.name, 'email', u.email, 'phone', u.phone, 'state', u.state, 'createdAt', portal.iso(u.created_at), 'seenAt', portal.iso(u.seen_at), 'book', portal.has_book(u.id), 'app', portal.has_app(u.id),
    'roles', (select coalesce(jsonb_agg(r.role order by r.role), '[]') from portal.roles r where r.user_id = u.id),
    'parts', (select to_jsonb(r.parts) from portal.roles r where r.user_id = u.id and r.role = 'assistant'),
    'homes', (select coalesce(jsonb_agg(jsonb_build_object('id', m.listing_id, 'as', m.as_role) order by m.listing_id, m.as_role), '[]') from portal.memberships m where m.user_id = u.id)
  )) order by u.created_at, u.id), '[]') from portal.users u where ${where})`;
const agg = (columns: string, table: string, order: string) => `(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(${columns})) order by ${order}), '[]') from portal.${table} t)`;
const KEYS = "'id', id, 'kind', kind, 'hash', code_hash, 'personId', user_id, 'listingId', listing_id, 'greeting', data->>'greeting', 'opens', data->>'opens', 'code', data->>'code', 'viewingId', data->>'viewingId', 'again', data->'again', 'createdAt', portal.iso(created_at), 'expiresAt', portal.iso(expires_at), 'usedAt', portal.iso(used_at), 'revokedAt', portal.iso(revoked_at)";
const VISITS = "'id', id, 'personId', user_id, 'listingId', listing_id, 'viewingId', viewing_id, 'start', portal.iso(start_at), 'createdAt', portal.iso(created_at), 'checkedInAt', portal.iso(checked_in_at), 'cancelledAt', portal.iso(cancelled_at)";
const REQUESTS = "'id', id, 'listingId', listing_id, 'pictures', pictures, 'at', portal.iso(asked_at)";
const SHARED = {
  rooms: `(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', r.user_id, 'greeting', r.greeting, 'homes',
      (select coalesce(jsonb_agg(h.words || jsonb_build_object('id', h.listing_id, 'addedAt', portal.iso(h.added_at)) order by h.place), '[]') from portal.room_homes h where h.user_id = r.user_id)))), '[]') from portal.rooms r)`,
  visits: agg(VISITS, "attendances", "created_at, id"),
  feedback: "(select coalesce(jsonb_agg(answer || jsonb_build_object('id', attendance_id, 'personId', user_id, 'at', portal.iso(at))), '[]') from portal.feedback)",
  questions: agg("'id', id, 'personId', user_id, 'listingId', listing_id, 'kind', kind, 'text', text, 'at', portal.iso(at), 'answer', answer, 'answeredAt', portal.iso(answered_at)", "questions", "at, id"),
  consents: agg("'id', id, 'listingId', listing_id, 'personId', user_id, 'name', name, 'says', says, 'how', how, 'text', text, 'version', version, 'at', portal.iso(at)", "seller_consents", "at, id"),
  pictureRequests: agg(REQUESTS, "picture_requests", "asked_at, id"),
  pictureAnswers: agg("'id', id, 'requestId', request_id, 'personId', user_id, 'name', name, 'says', says, 'notes', notes, 'text', text, 'version', version, 'at', portal.iso(at)", "picture_answers", "at, id"),
  talks: `(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', c.id, 'personId', c.user_id, 'listingId', c.listing_id, 'startedAt', portal.iso(c.started_at), 'sharedAt', portal.iso(c.shared_at)))
      || jsonb_build_object('turns', (select coalesce(jsonb_agg(x.turn || jsonb_build_object('id', x.id, 'at', portal.iso(x.at)) order by x.at, x.id), '[]') from portal.conversation_turns x where x.conversation_id = c.id)) order by c.started_at, c.id), '[]') from portal.conversations c)`,
  wishes: "(select coalesce(jsonb_agg(wish || jsonb_build_object('id', id, 'personId', user_id, 'createdAt', portal.iso(created_at)) order by created_at, id), '[]') from portal.saved_searches)",
  steps: agg("'id', id, 'listingId', listing_id, 'what', what, 'who', who, 'on', on_day, 'doneAt', portal.iso(done_at), 'createdAt', portal.iso(created_at)", "sale_steps", "created_at, id"),
  updates: agg("'id', id, 'listingId', listing_id, 'text', text, 'day', day, 'at', portal.iso(at)", "sale_updates", "at, id"),
  textRequests: agg("'id', id, 'listingId', listing_id, 'words', words, 'at', portal.iso(asked_at)", "text_requests", "asked_at, id"),
  textAnswers: agg("'id', id, 'requestId', request_id, 'personId', user_id, 'name', name, 'says', says, 'note', note, 'text', text, 'version', version, 'at', portal.iso(at)", "text_answers", "at, id"),
  rules: "(select coalesce((select rules from portal.settings), '{}'))",
};
const INTAKE = "'id', id, 'personId', user_id, 'createdAt', portal.iso(created_at), 'sentAt', portal.iso(sent_at), 'openedAt', portal.iso(opened_at)";
const intakes = (more: string) => `(select coalesce(jsonb_agg(intake || jsonb_strip_nulls(jsonb_build_object(${INTAKE}, ${more})) order by created_at, id), '[]') from portal.intakes)`;
/** The Studio may not ask for the money, not even to be told no. */
const books = (more = "") => `(select coalesce(jsonb_agg(facts || jsonb_strip_nulls(jsonb_build_object('id', id, 'personId', user_id, 'address', address, 'sharedAt', portal.iso(shared_at), 'createdAt', portal.iso(created_at)${more})) order by created_at, id), '[]') from portal.homes)`;
const bookEvents = (pictures: string) => `(select coalesce(jsonb_agg(event || jsonb_build_object('id', id, 'bookId', home_id, 'pictures', ${pictures}) order by event->>'on', id), '[]') from portal.home_events)`;
const STAFF = {
  ...SHARED,
  people: peopleSql(),
  cards: "(select coalesce(jsonb_agg(card), '[]') from portal.client_cards)",
  keys: agg(KEYS, "invitations", "created_at, id"),
  observations: "(select coalesce(jsonb_agg(observation || jsonb_build_object('id', attendance_id)), '[]') from portal.observations)",
  applications: "(select coalesce(jsonb_agg(form || jsonb_strip_nulls(jsonb_build_object('id', id, 'at', portal.iso(at), 'handledAt', portal.iso(handled_at))) order by at, id), '[]') from portal.applications)",
  previews: agg("'id', id, 'listingId', listing_id, 'from', portal.iso(from_at), 'until', portal.iso(until_at), 'chosen', to_jsonb(chosen), 'consentId', consent_id, 'stoppedAt', portal.iso(stopped_at)", "previews", "from_at, id"),
  intakes: intakes("'outcome', outcome"),
  sales: "(select coalesce(jsonb_agg(n), '[]') from portal.published_homes h, portal.sale_numbers(h.listing_id) n where h.locale = 'sv' and n is not null)",
  books: books(),
  bookEvents: bookEvents("'[]'::jsonb"),
  messages: "(select coalesce(jsonb_agg(message || jsonb_strip_nulls(jsonb_build_object('id', id, 'personId', user_id, 'kind', kind, 'at', portal.iso(at), 'sentAt', portal.iso(sent_at))) order by at, id), '[]') from (select * from portal.messages order by at desc limit 200) recent)",
};
const PERSON = {
  ...SHARED,
  // A version that is not out yet can only be seen by the seller, so it comes with the question and not from the library.
  pictureRequests: agg(`${REQUESTS}, 'views', portal.asked_pictures(id)`, "picture_requests", "asked_at, id"),
  people: peopleSql(),
  plans: "(select coalesce(jsonb_agg(plan || jsonb_build_object('id', user_id)), '[]') from portal.plans)",
  diaries: "(select coalesce(jsonb_agg(diary || jsonb_build_object('id', attendance_id, 'personId', user_id)), '[]') from portal.diaries)",
  intakes: intakes("'buyers', portal.intake_buyers(id)"),
  sales: "(select coalesce(jsonb_agg(portal.sale_numbers(m.listing_id)), '[]') from portal.memberships m where m.as_role = 'seller')",
  books: books(", 'money', money"),
  bookEvents: bookEvents("pictures"),
  receipts: "(select coalesce(jsonb_agg(receipt || jsonb_strip_nulls(jsonb_build_object('id', id, 'bookId', home_id, 'eventId', event_id)) order by receipt->>'on', id), '[]') from portal.receipts)",
  reminders: "(select coalesce(jsonb_agg(reminder || jsonb_strip_nulls(jsonb_build_object('id', id, 'bookId', home_id, 'on', on_day, 'toldAt', portal.iso(told_at))) order by on_day, id), '[]') from portal.home_reminders)",
  // Who else was let in early is nobody's business but Adam's.
  previews: agg("'id', id, 'listingId', listing_id, 'from', portal.iso(from_at), 'until', portal.iso(until_at), 'chosen', case when portal.me() = any (chosen) then jsonb_build_array(portal.me()) else '[]' end, 'consentId', consent_id, 'stoppedAt', portal.iso(stopped_at)", "previews", "from_at, id"),
};

/** Asks for everything. The database gives only what this person may see. */
async function load(q: Query, parts: Record<string, string>): Promise<Circle> {
  const [row] = await q<{ circle: Partial<Circle> }>(`select jsonb_build_object(${Object.entries(parts).map(([k, sql]) => `'${k}', ${sql}`).join(", ")}) as circle`);
  return whole(row!.circle);
}
/** Someone who chose what to be told about before there was a new kind of notice has said nothing about that one. */
function whole(found: Partial<Circle>): Circle {
  const circle = { ...emptyCircle(), ...found };
  return { ...circle, people: circle.people.map((p) => ({ ...p, notices: noticesOf(p) })) };
}
export const loadForStaff = (q: Query) => load(q, STAFF);
export const loadForPerson = (q: Query) => load(q, PERSON);
/** Only what a key needs: the key, its owner and whoever is signed in already. */
export async function loadForDoor(q: Query, hash: string, signedIn?: string): Promise<Circle> {
  const [row] = await q<{ circle: Partial<Circle> }>(
    `select jsonb_build_object(
       'keys', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(${KEYS}))), '[]') from portal.invitations where code_hash = $1),
       'people', ${peopleSql("u.id = $2 or u.id = (select user_id from portal.invitations where code_hash = $1)")},
       'visits', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(${VISITS}))), '[]') from portal.attendances where user_id = $2)
     ) as circle`,
    [hash, signedIn ?? null],
  );
  return whole(row!.circle);
}

/* ---- Writing ---- */

const ROWS = {
  users: (p: Person): Row => {
    const { language, notices, marketingAt, aiAt, leavingAt, tip, trial } = p;
    return { id: p.id, name: p.name, email: p.email, phone: p.phone, state: p.state, data: json({ language, notices, marketingAt, aiAt, leavingAt, tip, trial }), created_at: time(p.createdAt) };
  },
  invitations: (k: Circle["keys"][number]): Row => ({ id: k.id, kind: k.kind, user_id: k.personId, listing_id: k.listingId, code_hash: k.hash, data: json({ greeting: k.greeting, opens: k.opens, code: k.code, viewingId: k.viewingId, again: k.again }), created_at: time(k.createdAt), expires_at: time(k.expiresAt), used_at: time(k.usedAt), revoked_at: time(k.revokedAt) }),
  client_cards: (c: Circle["cards"][number]): Row => ({ user_id: c.id, card: json(c) }),
  attendances: (v: Circle["visits"][number]): Row => ({ id: v.id, user_id: v.personId, listing_id: v.listingId, viewing_id: v.viewingId, start_at: time(v.start), created_at: time(v.createdAt), checked_in_at: time(v.checkedInAt), cancelled_at: time(v.cancelledAt) }),
  diaries: ({ id, personId, ...diary }: Circle["diaries"][number]): Row => ({ attendance_id: id, user_id: personId, diary: json(diary) }),
  feedback: ({ id, personId, at, ...answer }: Circle["feedback"][number]): Row => ({ attendance_id: id, user_id: personId, answer: json(answer), at: time(at) }),
  observations: ({ id, ...o }: Circle["observations"][number]): Row => ({ attendance_id: id, observation: json(o) }),
  questions: (x: Circle["questions"][number]): Row => ({ id: x.id, user_id: x.personId, listing_id: x.listingId, kind: x.kind, text: x.text, at: time(x.at), answer: x.answer, answered_at: time(x.answeredAt) }),
  applications: ({ id, at, handledAt, ...form }: Circle["applications"][number]): Row => ({ id, form: json(form), at: time(at), handled_at: time(handledAt) }),
  seller_consents: (c: Circle["consents"][number]): Row => ({ id: c.id, listing_id: c.listingId, user_id: c.personId, name: c.name, says: c.says, how: c.how, text: c.text, version: c.version, at: time(c.at) }),
  // When, and for a question by whom, are the database's own words.
  picture_requests: (r: Circle["pictureRequests"][number]): Row => ({ id: r.id, listing_id: r.listingId, pictures: json(r.pictures) }),
  picture_answers: (a: Circle["pictureAnswers"][number]): Row => ({ id: a.id, request_id: a.requestId, user_id: a.personId, name: a.name, says: a.says, notes: json(a.notes), text: a.text, version: a.version }),
  previews: (p: Circle["previews"][number]): Row => ({ id: p.id, listing_id: p.listingId, from_at: time(p.from), until_at: time(p.until), chosen: list(p.chosen), consent_id: p.consentId, stopped_at: time(p.stoppedAt) }),
  conversations: (t: Talk): Row => ({ id: t.id, user_id: t.personId, listing_id: t.listingId, started_at: time(t.startedAt), shared_at: time(t.sharedAt) }),
  saved_searches: ({ id, personId, createdAt, ...wish }: Circle["wishes"][number]): Row => ({ id, user_id: personId, wish: json(wish), created_at: time(createdAt) }),
  plans: ({ id, ...plan }: Circle["plans"][number]): Row => ({ user_id: id, plan: json(plan) }),
  intakes: ({ id, personId, createdAt, sentAt, openedAt, outcome, buyers: _b, ...intake }: Circle["intakes"][number]): Row => ({ id, user_id: personId, intake: json(intake), created_at: time(createdAt), sent_at: time(sentAt), opened_at: time(openedAt), outcome }),
  sale_steps: (s: Circle["steps"][number]): Row => ({ id: s.id, listing_id: s.listingId, what: s.what, who: s.who, on_day: day(s.on), done_at: time(s.doneAt), created_at: time(s.createdAt) }),
  sale_updates: (u: Circle["updates"][number]): Row => ({ id: u.id, listing_id: u.listingId, text: u.text, day: day(u.day) }),
  text_requests: (r: Circle["textRequests"][number]): Row => ({ id: r.id, listing_id: r.listingId, words: json(r.words) }),
  text_answers: (a: Circle["textAnswers"][number]): Row => ({ id: a.id, request_id: a.requestId, user_id: a.personId, name: a.name, says: a.says, note: a.note, text: a.text, version: a.version }),
  homes: ({ id, personId, address, money, sharedAt, createdAt, ...facts }: Circle["books"][number]): Row => ({ id, user_id: personId, address, facts: json(facts), money: json(money), shared_at: time(sharedAt), created_at: time(createdAt) }),
  messages: ({ id, personId, kind, at, sentAt, ...message }: Message): Row => ({ id, user_id: personId, kind, message: json(message), at: time(at), sent_at: time(sentAt) }),
};
/** A new row leaves out what nobody has said, so that a role never needs the right to a column it does not use. */
const said = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined && !(v instanceof Cast && v.value === null)));

/** Writes only what differs. What the role may not write is refused by the database and takes the whole change with it. */
export async function saveCircle(q: Query, before: Circle, after: Circle) {
  const save = async <T extends { id: string }>(table: string, key: string, was: T[], now: T[], row: (one: T) => Row) => {
    if (was === now) return;
    const old = new Map(was.map((x) => [x.id, x]));
    for (const one of now) {
      const known = old.get(one.id);
      if (known === one) continue;
      await write(q, table, key, known && row(known), known ? row(one) : said(row(one)));
    }
  };
  await save("users", "id", before.people, after.people, ROWS.users);
  for (const p of after.people) {
    const old = before.people.find((x) => x.id === p.id);
    if (old === p) continue;
    for (const role of p.roles) if (!old?.roles.includes(role)) await write(q, "roles", "", undefined, { user_id: p.id, role, ...(role === "assistant" ? { parts: list(p.parts ?? []) } : {}) });
    if (old?.roles.includes("assistant") && p.roles.includes("assistant") && !same(old.parts, p.parts)) await q("update portal.roles set parts = array(select jsonb_array_elements_text($2::text::jsonb)) where user_id = $1 and role = 'assistant'", [p.id, JSON.stringify(p.parts ?? [])]);
    for (const role of old?.roles ?? []) if (!p.roles.includes(role)) await q("delete from portal.roles where user_id = $1 and role = $2", [p.id, role]);
    const has = (all: Person["homes"], h: Person["homes"][number]) => all.some((x) => x.id === h.id && x.as === h.as);
    for (const h of p.homes) if (!has(old?.homes ?? [], h)) await write(q, "memberships", "", undefined, { user_id: p.id, listing_id: h.id, as_role: h.as });
    for (const h of old?.homes ?? []) if (!has(p.homes, h)) await q("delete from portal.memberships where user_id = $1 and listing_id = $2 and as_role = $3", [p.id, h.id, h.as]);
  }
  await save("client_cards", "user_id", before.cards, after.cards, ROWS.client_cards);
  await save("invitations", "id", before.keys, after.keys, ROWS.invitations);
  for (const room of after.rooms) if (!before.rooms.includes(room)) await saveRoom(q, before.rooms.find((r) => r.id === room.id), room);
  await save("attendances", "id", before.visits, after.visits, ROWS.attendances);
  await save("diaries", "attendance_id", before.diaries, after.diaries, ROWS.diaries);
  await save("feedback", "attendance_id", before.feedback, after.feedback, ROWS.feedback);
  await save("observations", "attendance_id", before.observations, after.observations, ROWS.observations);
  await save("questions", "id", before.questions, after.questions, ROWS.questions);
  await save("applications", "id", before.applications, after.applications, ROWS.applications);
  await save("conversations", "id", before.talks, after.talks, ROWS.conversations);
  for (const t of after.talks) {
    const had = new Set(before.talks.find((x) => x.id === t.id)?.turns.map((x) => x.id));
    for (const { id, at, ...turn } of t.turns) if (!had.has(id)) await write(q, "conversation_turns", "", undefined, { id, conversation_id: t.id, user_id: t.personId, turn: json(turn), at: time(at) });
  }
  await save("saved_searches", "id", before.wishes, after.wishes, ROWS.saved_searches);
  await save("plans", "user_id", before.plans, after.plans, ROWS.plans);
  const gone = <T extends { id: string }>(was: T[], now: T[]) => (was === now ? [] : was.filter((x) => !now.some((y) => y.id === x.id)).map((x) => x.id));
  for (const id of gone(before.talks, after.talks)) await q("delete from portal.conversations where id = $1", [id]);
  for (const id of gone(before.wishes, after.wishes)) await q("delete from portal.saved_searches where id = $1", [id]);
  await save("intakes", "id", before.intakes, after.intakes, ROWS.intakes);
  await save("sale_steps", "id", before.steps, after.steps, ROWS.sale_steps);
  await save("sale_updates", "id", before.updates, after.updates, ROWS.sale_updates);
  await save("text_requests", "id", before.textRequests, after.textRequests, ROWS.text_requests);
  await save("text_answers", "id", before.textAnswers, after.textAnswers, ROWS.text_answers);
  await save("homes", "id", before.books, after.books, ROWS.homes);
  // Everything in a book carries the name of its owner, and the database checks that the book does too.
  const owner = (bookId: string) => after.books.find((b) => b.id === bookId)?.personId;
  await save("home_events", "id", before.bookEvents, after.bookEvents, ({ id, bookId, pictures, ...event }) => ({ id, home_id: bookId, user_id: owner(bookId), event: json(event), pictures: json(pictures) }));
  await save("receipts", "id", before.receipts, after.receipts, ({ id, bookId, eventId, ...receipt }) => ({ id, home_id: bookId, user_id: owner(bookId), event_id: eventId, receipt: json(receipt) }));
  await save("home_reminders", "id", before.reminders, after.reminders, ({ id, bookId, on, toldAt, ...reminder }) => ({ id, home_id: bookId, user_id: owner(bookId), reminder: json(reminder), on_day: day(on), told_at: time(toldAt) }));
  for (const [table, was, now] of [["intakes", before.intakes, after.intakes], ["sale_steps", before.steps, after.steps], ["receipts", before.receipts, after.receipts], ["home_reminders", before.reminders, after.reminders], ["home_events", before.bookEvents, after.bookEvents], ["homes", before.books, after.books]] as const)
    for (const id of gone<{ id: string }>([...was], [...now])) await q(`delete from portal.${table} where id = $1`, [id]);
  await save("seller_consents", "id", before.consents, after.consents, ROWS.seller_consents);
  await save("picture_requests", "id", before.pictureRequests, after.pictureRequests, ROWS.picture_requests);
  await save("picture_answers", "id", before.pictureAnswers, after.pictureAnswers, ROWS.picture_answers);
  await save("previews", "id", before.previews, after.previews, ROWS.previews);
  await save("messages", "id", before.messages, after.messages, ROWS.messages);
  if (before.rules !== after.rules) await q("update portal.settings set rules = $1::text::jsonb", [JSON.stringify(after.rules)]);
}
async function saveRoom(q: Query, before: ClientRoom | undefined, room: ClientRoom) {
  await q("insert into portal.rooms (user_id, greeting) values ($1, $2) on conflict (user_id) do update set greeting = excluded.greeting", [room.id, room.greeting ?? null]);
  for (const h of before?.homes ?? []) if (!room.homes.some((x) => x.id === h.id)) await q("delete from portal.room_homes where user_id = $1 and listing_id = $2", [room.id, h.id]);
  for (const [place, { id, addedAt, ...words }] of room.homes.entries())
    await q(
      `insert into portal.room_homes (user_id, listing_id, place, words, added_at) values ($1, $2, $3::int, $4::text::jsonb, $5::timestamptz)
       on conflict (user_id, listing_id) do update set place = excluded.place, words = excluded.words`,
      [room.id, id, place, JSON.stringify(words), addedAt],
    );
}

/* ---- What the Studio and the client's pages ask for ---- */

const oneAtATime = (q: Query) => q("select pg_advisory_xact_lock(hashtext('portal.people'))");
const now = () => new Date().toISOString();

/** The people as this member of the staff may see them. Whoever Adam removed a while ago is cleared away first. */
export async function openCircle(db: Db, me: string, files?: Files): Promise<Circle> {
  const circle = await db.as("portal_studio", loadForStaff, me);
  const owner = circle.people.find((p) => p.id === me)?.roles.includes("owner");
  const due = owner ? dueToGo(circle, now()) : undefined;
  if (!due || !(due.people.length || due.applications.length)) return circle;
  for (const id of due.people) await forgetPerson(db, me, id, files);
  await db.as("portal_studio", async (q) => { for (const id of due.applications) await q("select portal.forget_application($1)", [id]); }, me);
  return db.as("portal_studio", loadForStaff, me);
}
export const runStaff = (db: Db, me: string, command: StaffCommand): Promise<Circle> =>
  db.as("portal_studio", async (q) => {
    await oneAtATime(q);
    if (command.do === "ask-pictures") {
      const library = await loadLibrary(q, "adam");
      if (!mayAskAbout(library, records(library).find((r) => r.stored.listing.id === command.listingId), command.pictures)) throw new InputError("command.pictures");
    }
    if (command.do === "ask-text") {
      // The seller says yes to the very words that stand on the page, and to no others.
      const record = records(await loadLibrary(q, "adam")).find((r) => r.stored.listing.id === command.listingId);
      if (!record || !same(textToAsk(record.home), command.words)) throw new InputError("command.words");
    }
    const before = await loadForStaff(q);
    await saveCircle(q, before, applyStaff(before, command, me, now(), command.do === "intake" ? await openPictures(q) : undefined));
    return loadForStaff(q);
  }, me);
/** The pictures on the pages that are out, exactly as they are shown there. */
async function openPictures(q: Query): Promise<Look> {
  return lookIn((await q<{ home: Home }>("select home from portal.published_homes where open and locale = 'sv'")).map((r) => r.home));
}

export const openOwn = (db: Db, me: string): Promise<Circle> => db.as("portal_person", loadForPerson, me);
export async function runClient(db: Db, me: string, command: ClientCommand, files?: Files): Promise<Circle> {
  const { circle, left } = await db.as("portal_person", async (q) => {
    const before = await loadForPerson(q);
    const open = new Set((await q<{ id: string }>("select listing_id as id from portal.published_homes where open and locale = 'sv'")).map((r) => r.id));
    const after = applyClient(before, me, command, (id) => open.has(id), now());
    await saveCircle(q, before, after);
    const kept = new Set(ownFiles(after));
    const dropped = ownFiles(before).filter((f) => !kept.has(f));
    const paths = dropped.length ? await q<{ path: string }>("select * from portal.drop_files(array(select jsonb_array_elements_text($1::text::jsonb))) as path", [JSON.stringify(dropped)]) : [];
    return { circle: await loadForPerson(q), left: paths };
  }, me);
  await Promise.all(left.map(({ path }) => files?.remove(path)));
  return circle;
}
/** The names of the pictures and receipts a client has put in their passes and books. */
const ownFiles = (c: Circle) => [...c.diaries.flatMap((d) => d.pictures.map((p) => p.file)), ...c.bookEvents.flatMap((e) => e.pictures.map((p) => p.file)), ...c.receipts.flatMap((r) => r.file?.file ?? [])];

/** Everything about one person goes, and their files with it. The database checks that `me` may do it. */
export async function forgetPerson(db: Db, me: string, who: string, files?: Files) {
  const paths = await db.as(me === who ? "portal_person" : "portal_studio", (q) => q<{ path: string }>("select * from portal.forget_person($1) as path", [who]), me);
  await Promise.all(paths.map(({ path }) => files?.remove(path)));
}

/** Tells those who have signed up for a viewing that has got a new time, and those whose search fits a home that has just come out. */
export async function announce(q: Query, before: Library, after: Library) {
  const known = new Set(openHomes(before).map((h) => h.id));
  const fresh = openHomes(after).filter((h) => !known.has(h.id));
  const [due] = await q("select 1 as one from portal.attendances where checked_in_at is null and cancelled_at is null and (start_at is null or start_at > now()) limit 1");
  if (!due && !fresh.length) return;
  const circle = await loadForStaff(q);
  const at = now();
  const news = [
    ...movedViewings(openHomes(before), openHomes(after), circle, at).map((m) => ({ ...m, kind: "viewing" as const })),
    ...fresh.flatMap((h) => [...new Set(circle.wishes.filter((w) => fits({ ...h, roomCount: h.rooms }, w)).map((w) => w.personId))].map((personId) => ({ personId, listingId: h.id, kind: "match" as const }))),
  ];
  await saveCircle(q, circle, news.reduce((c, m) => tell(c, m.personId, m.kind, at, { listingId: m.listingId }), circle));
}

/** Tells whoever has something in their book of value to see to today. Gives back how many. */
export const remind = (db: Db, me: string): Promise<number> =>
  db.as("portal_studio", async (q) => {
    const due = await q<{ id: string }>("select * from portal.remind() as id");
    if (!due.length) return 0;
    const circle = await loadForStaff(q);
    await saveCircle(q, circle, due.reduce((c, { id }) => tell(c, id, "reminder", now()), circle));
    return due.length;
  }, me);
/** Leaves the morning letter among what is to be sent, once a day at the most. */
export const postLetter = (db: Db, me: string, to: string, write: (circle: Circle) => string): Promise<boolean> =>
  db.as("portal_studio", async (q) => {
    await oneAtATime(q);
    const [had] = await q("select 1 as one from portal.messages where kind = 'morning' and (at at time zone 'Europe/Stockholm')::date = (now() at time zone 'Europe/Stockholm')::date");
    if (had) return false;
    const circle = await loadForStaff(q);
    if (!circle.rules.morning) return false;
    await leave(q, { id: newId(), personId: me, kind: "morning", channel: "email", to, text: write(circle), at: now() });
    return true;
  }, me);
const leave = (q: Query, message: Message) => write(q, "messages", "id", undefined, said(ROWS.messages(message)));
/* ---- Files that belong to a person ---- */

/** What a sound file from a phone or a browser begins with. Anything else is not taken in. */
function soundType(b: Uint8Array): { type: string; end: string } | undefined {
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { type: "audio/webm", end: "webm" };
  if (text(4, 8) === "ftyp") return { type: "audio/mp4", end: "m4a" };
  if (text(0, 4) === "OggS") return { type: "audio/ogg", end: "ogg" };
  return undefined;
}
const keepFile = (q: Query, id: string, person: string, kind: "voice" | "intake" | "picture" | "receipt", file: object) => q("insert into portal.person_files (id, user_id, kind, file) values ($1, $2, $3, $4::text::jsonb)", [id, person, kind, JSON.stringify(file)]);

/** A spoken message from the Studio to one client. Gives back its name. */
export async function addVoice(db: Db, files: Files, me: string, client: string, bytes: Uint8Array): Promise<string | undefined> {
  const kind = soundType(bytes);
  if (!kind) return undefined;
  const id = newId();
  const path = `private/${id}.${kind.end}`;
  await db.as("portal_studio", async (q) => {
    await keepFile(q, id, client, "voice", { path, type: kind.type });
    await files.write(path, bytes);
  }, me);
  return id;
}
/** Upright, small enough for a page and without place or time. */
async function keepPicture(db: Db, files: Files, by: { role: "portal_person" | "portal_studio"; me: string }, whose: string, kind: "intake" | "picture" | "receipt", bytes: Uint8Array): Promise<OwnPicture> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 80e6 }).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer({ resolveWithObject: true });
  const id = newId();
  const path = `private/${id}.webp`;
  await db.as(by.role, async (q) => {
    await keepFile(q, id, whose, kind, { path, type: "image/webp" });
    await files.write(path, data);
  }, by.me);
  return { file: id, width: info.width, height: info.height };
}
export const addOwnPicture = (db: Db, files: Files, me: string, bytes: Uint8Array) => keepPicture(db, files, { role: "portal_person", me }, me, "picture", bytes);
/** A picture or a floor plan that Adam puts in a presentation for one person. */
export const addIntakePicture = (db: Db, files: Files, me: string, client: string, bytes: Uint8Array) => keepPicture(db, files, { role: "portal_studio", me }, client, "intake", bytes);
/** A receipt: a photograph of it, or the file the shop sent. */
export async function addReceipt(db: Db, files: Files, me: string, bytes: Uint8Array): Promise<NonNullable<Receipt["file"]>> {
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return { ...(await keepPicture(db, files, { role: "portal_person", me }, me, "receipt", bytes)), type: "image/webp" };
  const id = newId();
  const path = `private/${id}.pdf`;
  await db.as("portal_person", async (q) => {
    await keepFile(q, id, me, "receipt", { path, type: "application/pdf" });
    await files.write(path, bytes);
  }, me);
  return { file: id, type: "application/pdf" };
}
export async function openPersonFile(db: Db, files: Files, id: string, me: string, staff: boolean) {
  const ask = (role: "portal_person" | "portal_studio") => db.as(role, (q) => q<{ file: { path: string; type: string } }>("select file from portal.person_files where id = $1", [id]), me);
  const [row] = (await ask("portal_person")).concat(staff ? await ask("portal_studio") : []);
  const bytes = row && (await files.read(row.file.path));
  return bytes && { bytes, type: row.file.type };
}
