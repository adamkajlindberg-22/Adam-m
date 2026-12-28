# Ljuset hemma

A private home portal for one estate agent: website now, iOS and Android app on the same foundation.

| Path | What it is |
| --- | --- |
| `apps/web` | The website (Next.js) |
| `apps/mobile` | The app's foundation (Expo) |
| `packages/domain` | Listings, the library in layers, sun and light, lending rules, leads. No framework code |
| `packages/server` | The database, the reading of the agent's profile, files and the `portal` command |
| `packages/design` | Colours for four lights, type and motion, shared by web and app |
| `packages/i18n` | All texts and number formats, Swedish and English. The Studio's words are a part of their own |
| `tools/map` | Builds the map layers and the agent's areas from Overture Maps and ESA WorldCover |

## Start

You need Postgres 16 or later. Copy `.env.example` to `.env` and fill it in.

```bash
pnpm install
pnpm portal migrate
pnpm portal sync
pnpm portal seed
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm portal migrate` | Builds the database, or brings it up to date |
| `pnpm portal sync` | Reads the agent's profile now, and prints what waits for the agent and what lacks English |
| `pnpm portal seed` | Puts in our own first layer once: rooms, floor plans, translations and questions |
| `pnpm portal dump <file>` | Writes the whole library to a file, for the browser tests and the private test link |
| `pnpm portal reset [e-mail]` | Takes away passkeys, codes and sessions, for the agent or an assistant who has lost a phone |

Listings, pictures and documents are **not in git**: the source has not yet given its written consent, and this
repository is public. They live in the database and in `DATA_DIR`. Without them the site shows designed empty pages and
never made-up homes.

## How listings work

1. **Source.** `ListingSource` is the only door in. `maklarringenSource` reads the agent's own profile page and the
   homes it lists, checks that each one is the agent's, and copies pictures and documents.
2. **Store.** `foldSnapshot` compares with what is stored. A home that disappears is hidden and flagged, never deleted.
   A profile that suddenly lists nothing is believed only when the next reading says the same.
3. **The agent's layer.** Everything written in the Studio lies on top and always wins. The import's database role
   cannot write there. When the source changes a fact the agent has written over, the Studio shows both.
4. **Published pages.** Visitors read only a finished projection per language, made again after each reading and each
   edit. The pages never ask the source for anything, so they work when it is down.

`forPublicFeed` strips homes that are exclusive to the portal. A fact nobody has given is left out, and the page then has
no field for it.

### The schedule

`apps/web/vercel.json` calls `/api/sync` every hour in the daytime and once each night. The night's reading also checks
that every picture and document is still in place. Another host can call the same address with
`Authorization: Bearer $CRON_SECRET`.

### Files

`Files` in `packages/server/src/files.ts` keeps pictures and documents on disk. A host without a lasting disk needs a
second implementation of its three calls, for a storage service.

### Who may do what

| Database role | May |
| --- | --- |
| `anon` | Read the published pages, nothing else |
| `portal_importer` | Write what comes from the source. Never the agent's layer or homes |
| `portal_studio` | Write the agent's layer, homes, files and clients. Never the source's facts. An assistant's rights are checked in the database too |
| `portal_person` | A signed-in client. Read and write their own rows only |
| `portal_door` | Keys, sign-in and sessions, before anyone is known |

Row level security is on for every table from the first migration, and `packages/server/test` tries to read and write as
the wrong role.

## The Studio

`/studio` and `/en/studio`, closed until `STUDIO_KEY` and `PORTAL_SECRET` are set. The key is the first step in and an
authenticator app or a passkey the second. A session ends after 30 minutes without use. There the agent answers questions, writes over facts and texts, places and labels pictures, adds
viewings and documents, enters homes by hand or from a file, edits the profile and sees every reading.

`studio/gateway.ts` is the Studio's only way to its data: the portal's server, or the test link's data store.

## People and keys

- **State.** `packages/domain/src/people` holds the rules as pure functions on one `Circle`: `applyStaff`, `applyClient`,
  `openKey`, `applyLead`. The server and the test link use the same ones.
- **What a visitor sees.** `shortPortal` makes the short version. `portalFor` gives each client what their roles allow.
  The database publishes the two apart, so a page for visitors never holds the rest.
- **Keys.** Only a hash is stored. A personal key lasts 30 days and 24 hours after its first use, a sign-in link 15
  minutes. A QR sign belongs to one viewing and asks for a name.
- **Previews** are off until the agent has written rules in the Studio, and each one needs the seller's written consent.
- **Documents** open through a sealed personal link that expires. A seller's own documents are stamped with the reader's
  name.
- **Messages** (`portal.messages`) wait for a mail and text service. Until one is chosen the Studio shows them to the
  agent, who sends them by hand.

Set `SITE_URL` on the real site: passkeys belong to that address. `PLAIN_HTTP=1` lets the browser tests keep cookies
without https, and must never be set anywhere else.

## Languages

Swedish pages live at `/…` and English ones at `/en/…`, from the two route folders `app/(sv)` and `app/en`. Both hold
only calls to `lib/pages.tsx`, so a page is written once.

- The portal's own words: `packages/i18n/src/{sv,en}.ts`. A missing English word is a type error.
- Our own captions for listings: `packages/domain/src/listings/overrides/en.json`.
- The listings' texts: the `translations` table, seeded from `packages/domain/src/fixtures/private/en.json`, which is not
  in git for the same reason as the listings. What the agent writes in the Studio carries its own English.

Translations are keyed by the Swedish sentence. When the source changes a sentence, the English page shows the Swedish
one until it is translated again, and the import prints which ones are missing.

## Light and dark

Four lights: dawn and day are light, dusk and night are dark. The portal follows the daylight in Stockholm until the
visitor picks light or dark, which is kept in the browser. `lib/light-script.ts` sets it before the first paint.

## Check

```bash
pnpm typecheck
pnpm test
pnpm e2e
```

`e2e` runs every page on four screen sizes with accessibility rules, keyboard, calculator, floor plan and map. It compares
with `.data/library.json`, so run `pnpm portal dump .data/library.json` first.

`e2e/studio.spec.ts` runs the whole chain against a made-up agency: a change at the source, a source that is down, a home
that disappears, a home entered by hand. It builds a database of its own on the server in `TEST_DATABASE_URL`, and is
skipped without it.

The specs for pages and tools let in a made-up client first (`e2e/member.ts`), because visitors only get the short version.
It needs `DATABASE_URL`, and is forgotten again afterwards. `e2e/people.spec.ts` walks the whole way from invitation and QR
sign to a deleted account, on a slowed-down line.

## Private test link

`pnpm --filter @ljuset/web preview:build` packs the same pages into `apps/web/preview/dist`, a folder that needs no
server, and the rows of its data store into `.data/link`.

- The link declares `db` with the rules in `preview/parts.ts`, `assets`, `microphone` and `downloads`.
- `studio/*` holds the library and only the link's owner can read it. `shown/*` is what visitors read.
- The page itself writes `studio/own`, `studio/edits`, `studio/profile` and `shown/*`. Before a new snapshot is written,
  read those three rows, because they hold what the agent has done in the link since. Never write `studio/clients` and
  `studio/voice-*`: they are the agent's own trials with made-up clients.
- Set `LINK_ADDRESS` to the link's address when building, so that keys and QR codes point to it.
