import { buildPortal, englishOf, heldHomes, shortPortal, translatePortal, type Library } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import type { Query } from "./db";

const json = (value: unknown) => JSON.stringify(value);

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
