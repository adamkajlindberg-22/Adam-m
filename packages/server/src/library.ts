import { buildPortal, emptyLibrary, englishOf, heldHomes, OWN, same, shortPortal, translatePortal, type Home, type Library, type ListingDocument, type ModelResult, type Portal, type StoredListing } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import type { Query } from "./db";

const json = (value: unknown) => JSON.stringify(value);

/** One writer at a time, so a reading of the source and an edit in the Studio never build on an old library. */
export const lock = (q: Query) => q("select pg_advisory_xact_lock(hashtext('portal.library'))");

export async function loadLibrary(q: Query, owner: "source" | "adam" = "source"): Promise<Library> {
  type Rows = { stores: Omit<Library["stores"][number], "listings">[]; listings: (StoredListing & { source: string })[] } & Omit<Library, "stores">;
  // One statement, so everything comes from the same moment.
  const [row] = await q<{ library: Rows }>(`
    select jsonb_build_object(
      'stores', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('source', source, 'syncedAt', portal.iso(synced_at), 'agent', agent)) order by source = '${OWN}', source), '[]') from portal.stores),
      'listings', (select coalesce(jsonb_agg(jsonb_build_object('source', source, 'listing', facts, 'firstSeen', portal.iso(first_seen), 'lastSeen', portal.iso(last_seen))
        || case when missing_since is null then '{}' else jsonb_build_object('missingSince', portal.iso(missing_since)) end order by first_seen, id), '[]') from portal.listings),
      'edits', (select coalesce(jsonb_agg(edit order by listing_id), '[]') from portal.listing_overrides),
      'profile', (select edit from portal.profile),
      'media', (select coalesce(jsonb_object_agg(id, picture), '{}') from portal.media),
      'documents', (select coalesce(jsonb_object_agg(d.id, d.file || case when r.hash = d.file->>'hash' then jsonb_strip_nulls(jsonb_build_object('read', r.hash, 'report', r.report)) else '{}' end), '{}')
        from portal.documents d left join portal.document_reads r on r.document_id = d.id),
      'versions', (select coalesce(jsonb_object_agg(id, jsonb_strip_nulls(jsonb_build_object('id', id, 'of', media_id, 'base', base, 'recipe', recipe, 'label', label, 'test', case when test then true end, 'by', by, 'at', portal.iso(at)))), '{}') from portal.media_versions),
      'films', (select coalesce(jsonb_object_agg(id, film || jsonb_build_object('id', id, 'listingId', listing_id, 'by', by, 'at', portal.iso(at))), '{}') from portal.films),
      'guide', (select edit from portal.guide),
      'changed', (select jsonb_agg(jsonb_build_object('url', url, 'checkedAt', portal.iso(checked_at), 'lost', lost) order by url) from portal.knowledge_sources where not ok),
      'english', (select coalesce(jsonb_object_agg(swedish, english), '{}') from portal.translations),
      'runs', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'source', source, 'startedBy', started_by, 'startedAt', portal.iso(started_at),
        'finishedAt', portal.iso(finished_at), 'status', status, 'report', report, 'failedFiles', failed_files, 'error', error)) order by started_at desc), '[]')
        from (select * from portal.sync_runs order by started_at desc limit 30) recent)
    ) as library`);
  // Only the Studio may see what a model has given. The import has no use for it.
  const results = owner === "source" ? [] : await q<{ id: string; result: ModelResult }>("select id, made || jsonb_build_object('id', id, 'of', media_id, 'test', test, 'model', model, 'by', by, 'at', portal.iso(at)) as result from portal.model_results");
  const { listings, stores, profile, guide, changed, ...rest } = row!.library;
  return {
    ...emptyLibrary(),
    ...rest,
    ...(profile ? { profile } : {}),
    ...(guide ? { guide } : {}),
    ...(changed ? { changed } : {}),
    results: Object.fromEntries(results.map((r) => [r.id, r.result])),
    stores: stores.map((s) => ({ ...s, listings: listings.filter((l) => l.source === s.source).map(({ source: _s, ...l }) => l) })),
  };
}

/** Writes only what differs, so the log tells what really changed. */
export async function saveLibrary(q: Query, before: Library, after: Library, owner: "source" | "adam") {
  const known = new Map(before.stores.flatMap((s) => s.listings.map((l) => [l.listing.id, l])));
  for (const store of after.stores) {
    if (before.stores.includes(store)) continue;
    await q(
      `insert into portal.stores (source, synced_at, agent) values ($1, $2::timestamptz, $3::text::jsonb)
       on conflict (source) do update set synced_at = excluded.synced_at, agent = excluded.agent`,
      [store.source, store.syncedAt, store.agent ? json(store.agent) : null],
    );
    for (const { listing, firstSeen, lastSeen, missingSince } of store.listings) {
      const old = known.get(listing.id);
      if (old && old.lastSeen === lastSeen && old.missingSince === missingSince && same(old.listing, listing)) continue;
      // Adam's role may not write `missing_since` afterwards: his own homes are never missing.
      const rest = owner === "source" ? ", missing_since = excluded.missing_since" : "";
      await q(
        `insert into portal.listings (id, source, facts, first_seen, last_seen, missing_since) values ($1, $2, $3::text::jsonb, $4::timestamptz, $5::timestamptz, $6::timestamptz)
         on conflict (id) do update set facts = excluded.facts, last_seen = excluded.last_seen${rest}`,
        [listing.id, store.source, json(listing), firstSeen, lastSeen, missingSince ?? null],
      );
    }
  }
  for (const [id, picture] of Object.entries(after.media)) {
    if (same(before.media[id], picture)) continue;
    const change = owner === "source" ? "do update set picture = excluded.picture" : "do nothing";
    await q(`insert into portal.media (id, owner, picture) values ($1, $2, $3::text::jsonb) on conflict (id) ${change}`, [id, owner, json(picture)]);
  }
  // What has been done to pictures comes before the layer that points at it. All of it can only be added to.
  const added = <T,>(kind: (l: Library) => Record<string, T>) => Object.entries(kind(after)).filter(([id]) => !kind(before)[id]) as [string, T][];
  for (const [id, { of, test, model, id: _i, at: _a, by: _b, ...made }] of added((l) => l.results))
    await q("insert into portal.model_results (id, media_id, made, test, model) values ($1, $2, $3::text::jsonb, $4::boolean, $5)", [id, of, json(made), test, model]);
  for (const [id, v] of added((l) => l.versions))
    await q("insert into portal.media_versions (id, media_id, base, recipe, label, test) values ($1, $2, $3, $4::text::jsonb, $5::text::jsonb, $6::boolean)", [id, v.of, v.base, json(v.recipe), v.label ? json(v.label) : null, !!v.test]);
  for (const [id, { id: _i, listingId, at: _a, by: _b, ...film }] of added((l) => l.films)) await q("insert into portal.films (id, listing_id, film) values ($1, $2, $3::text::jsonb)", [id, listingId, json(film)]);
  for (const edit of after.edits) {
    if (before.edits.includes(edit)) continue;
    await q("insert into portal.listing_overrides (listing_id, edit) values ($1, $2::text::jsonb) on conflict (listing_id) do update set edit = excluded.edit, updated_at = now()", [edit.id, json(edit)]);
  }
  if (after.profile && after.profile !== before.profile) {
    await q("insert into portal.profile (edit) values ($1::text::jsonb) on conflict (only_one) do update set edit = excluded.edit, updated_at = now()", [json(after.profile)]);
  }
  if (after.guide && after.guide !== before.guide) {
    await q("insert into portal.guide (edit) values ($1::text::jsonb) on conflict (only_one) do update set edit = excluded.edit, updated_at = now()", [json(after.guide)]);
  }
  for (const [id, { read: _r, report: _s, ...file }] of Object.entries(after.documents)) {
    // What has been read out of a file is written by `readDocuments`, never here.
    if (before.documents[id]?.hash === file.hash && before.documents[id]?.path === file.path) continue;
    await q(`insert into portal.documents (id, file) values ($1, $2::text::jsonb) on conflict (id) ${owner === "source" ? "do update set file = excluded.file" : "do nothing"}`, [id, json(file)]);
  }
}

/**
 * Builds the pages anew from the library, after a reading of the source and after an edit alike. Anyone may read the short
 * ones. The whole home and its documents lie in tables of their own, where the database asks who is reading.
 */
export async function publish(q: Query, library: Library) {
  const open = buildPortal(library, ENTRANCE);
  const held = buildPortal(library, ENTRANCE, heldHomes(library)).homes;
  const english = englishOf(library, OVERRIDES_IN_ENGLISH);
  const homes = [...open.homes, ...held];
  const isOpen = new Set(open.homes.map((h) => h.id));
  const both = { sv: { ...open, homes }, en: translatePortal({ ...open, homes }, english) };
  for (const [locale, portal] of Object.entries(both)) {
    const short = shortPortal({ ...portal, homes: portal.homes.filter((h) => isOpen.has(h.id)) });
    await q("insert into portal.published (locale, portal) values ($1, $2::text::jsonb) on conflict (locale) do update set portal = excluded.portal, published_at = now()", [locale, json(short)]);
    for (const [place, home] of portal.homes.entries())
      await q(
        `insert into portal.published_homes (locale, listing_id, place, open, home) values ($1, $2, $3::int, $4::boolean, $5::text::jsonb)
         on conflict (locale, listing_id) do update set place = excluded.place, open = excluded.open, home = excluded.home`,
        [locale, home.id, place, isOpen.has(home.id), json({ ...home, documents: [] })],
      );
  }
  const documents = homes.flatMap((h) => h.documents.map((document, place) => ({ document, place, home: h.id })));
  for (const { document, place, home } of documents)
    await q(
      `insert into portal.document_access (document_id, listing_id, level, place, open, document) values ($1, $2, $3, $4::int, $5::boolean, $6::text::jsonb)
       on conflict (document_id) do update set listing_id = excluded.listing_id, level = excluded.level, place = excluded.place, open = excluded.open, document = excluded.document`,
      [document.id, home, document.access, place, isOpen.has(home), json(document)],
    );
  // What is no longer among the pages is shut, not removed.
  const ids = (list: string[]) => json(list);
  await q("update portal.published_homes set open = false where open and not ($1::text::jsonb ? listing_id)", [ids(homes.map((h) => h.id))]);
  await q("update portal.document_access set level = 'none' where level <> 'none' and not ($1::text::jsonb ? document_id)", [ids(documents.map((d) => d.document.id))]);
}

/** What a visitor may read. */
export async function readPortal(q: Query, locale: string): Promise<Portal> {
  const [row] = await q<{ portal: Portal }>("select portal from portal.published where locale = $1", [locale]);
  return row?.portal ?? { homes: [] };
}

/** The same pages for someone signed in: whole where their key fits, short where it does not. */
export async function readPortalAs(q: Query, locale: string): Promise<Portal> {
  const short = await readPortal(q, locale);
  const homes = await q<{ id: string; open: boolean; home: Home; documents: ListingDocument[]; until: string | null }>(
    `select h.listing_id as id, h.open, h.home,
       (select coalesce(jsonb_agg(d.document order by d.place), '[]') from portal.document_access d where d.listing_id = h.listing_id) as documents,
       (select portal.iso(max(p.until_at)) from portal.previews p where p.listing_id = h.listing_id and p.stopped_at is null and now() between p.from_at and p.until_at) as until
     from portal.published_homes h where h.locale = $1 and (h.open or not portal.is_staff()) order by h.place`,
    [locale],
  );
  const whole = new Map(homes.map(({ id, home, documents, open, until }) => [id, { ...home, documents, ...(open ? {} : { early: until ?? "" }) }]));
  const open = new Set(short.homes.map((h) => h.id));
  return { ...short, homes: [...homes.filter((h) => !open.has(h.id)).map((h) => whole.get(h.id)!), ...short.homes.map((h) => whole.get(h.id) ?? h)] };
}
