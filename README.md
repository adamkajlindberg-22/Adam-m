# Ljuset hemma

A private home portal for one estate agent: a website and an app for iOS and Android on the same foundation.

| Path | What it is |
| --- | --- |
| `apps/web` | The website (Next.js) |
| `apps/mobile` | The app for iOS and Android (Expo). Has a [guide of its own](apps/mobile/README.md) |
| `packages/domain` | Listings, the library in layers, sun and light, lending and tax rules, knowledge, areas, leads. No framework code |
| `packages/concierge` | Finds the sources for a question and keeps an answer to them, with or without an AI |
| `packages/darkroom` | Develops pictures in the browser and on the server with the same code: light, lines, hiding, labels, export |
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
| `pnpm portal read` | Reads the text of documents that are new or changed, page by page, and scanned pages as pictures |
| `pnpm portal check` | Asks the sources of the knowledge whether they still say what our answers build on |
| `pnpm quality` | Says what measuring the answers would cost. With `--run` it does it, and needs a key |
| `pnpm portal dump <file>` | Writes the whole library to a file, for the browser tests and the private test link |
| `pnpm portal backup [check]` | Makes today's copy of the database and the files, or tries every file in the newest one |
| `pnpm portal restore [day]` | Puts a copy back in an empty database |
| `pnpm portal reviewer [off]` | Opens or closes the made-up account for those who review the app at Apple and Google |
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
second implementation of its calls, for a storage service.

### Copies

Every night `/api/kopia` writes a copy of every row and every file to `BACKUP_DIR`, locked with `BACKUP_KEY`. A file is
stored once, and 14 days are kept, so what a client has removed is gone from the copies two weeks later. Sign-ins are left out.

To put one back, create an empty database, point `DATABASE_URL` and `DATA_DIR` at it and run `pnpm portal restore`. It tries
every file first, builds the database as it was that day, fills it, compares each table and brings it up to date. It never
writes in a portal that is in use. Someone who left after the copy was made is back, and has to be removed again.

`BACKUP_DIR` is a folder now. It must lie on another machine or service than the portal, and a host without a lasting disk
needs the same second implementation of `Files` as above. Keep `BACKUP_KEY` and `PORTAL_SECRET` outside both.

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

The views come when they are opened (`studio/later.tsx`), and the rest when there is nothing else to do. A small helper
that the first view needs must not live in the module of a large view, or it brings the whole of it along.

The first page (`studio/Start.tsx`) holds the shortcuts, the day and the homes. `studio/Find.tsx` searches homes, their
tools, clients and pages, and opens with Ctrl+K.

`studio/gateway.ts` is the Studio's only way to its data: the portal's server, or the test link's data store.

## The workshops

Each home in the Studio has a checklist from raw pictures to a finished page, and five workshops. `workshop/Head.tsx` leads
from one to the next.

**Pictures.** An original is stored once and never written over; the database refuses it. A version is a recipe
(`domain/src/pictures/recipe.ts`) that the server develops itself, so the label is worked out from what was done and never
taken from the browser. `limits.ts` refuses recipes that would hide too much. A labelled version carries its label in the
pixels, the caption and the metadata, and the page always links to the original. Every step is written to a log that
cannot be changed.

The ready looks (`LOOKS` in `darkroom/src/auto.ts`) are nothing but light and colour, so they never need a label.

**Furnishing, changes and evening light** go through `PictureModel` in `server/src/darkroom.ts`. No service is chosen yet,
so a stand-in draws in lines where things would be. Its pictures are marked as tests and never reach a visitor.

**The direction** (`direction.ts`) is order, light and movement. The preview beside it is the real page in a frame.

**Texts.** `domain/src/texts` writes a draft from the home's facts and checks every sentence against facts, documents and
registers. With `CONCIERGE_API_KEY` an AI may write the draft instead, from the facts alone, and a sentence with something
the facts do not say is struck out before the agent sees it.

**Film** is made in the agent's browser, upright or lying, with or without the agent's voice, and kept as an MP4.
`mayFilm` lets only pictures into a film that may be on the page, with their labels.

**Posts and signs** (`workshop/Posts.tsx`) draw the home for a feed, a story, a link or an A4 sheet, with a text made of
its facts. A picture's label comes along, and the address only when the page is open. Nothing is sent anywhere: the agent
fetches the files and posts them by hand.

**The seller** can say yes to the pictures from the portal. The agent can choose to hold a picture back until then.

`e2e/workshop.spec.ts` takes a made-up home from raw pictures to a finished page and tries to get round the labels.

> A host with a limit on the size of a request (Vercel: about 4.5 MB) needs pictures and films to go straight to the
> storage service. That belongs with the second implementation of `Files`.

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

## Mandates

The rules are in `packages/domain/src/people`, the tables in `0005_mandates.sql`, the Studio's part in
`studio/mandates` and the clients' in `client/selling`.

- **The presentation** (`intake.ts`) is made for one possible seller before the meeting: where the home lies, a plan,
  picture ideas and how many are looking. It is sent as a personal key and never holds a price.
- **The buyers' count** (`buyersLike` in `wishes.ts`) is the exact number of clients whose own active wishes suit the
  home. It is counted when it is shown, never rounded, and no name leaves the Studio.
- **The sale** (`sale.ts`) is the seller's side: a timeline, what waits for them, the interest and what guests have
  said. The seller says yes to pictures and texts there, and the exact wording they answered to is kept.
- **The home's book** (`book.ts`) belongs to the owner. The agent sees that a book exists, and nothing in it unless
  the owner shares it, and never what it has cost. The sum of repairs that may count towards the tax uses the dated rates under Knowledge.
- **The morning letter** (`letter.ts`) is in the Studio every day. `/api/morgon` also puts it among the messages, once a
  day at half past six in Stockholm, for whoever has asked for it.
- **Goals** (`goalsOf`) count what has happened in the portal since the first client. Nothing is filled in backwards.

`e2e/mandates.spec.ts` walks from an empty presentation to a sent key in under ten minutes, and tries to open what
belongs to someone else.

## Knowledge

- **Rules and rates** (`domain/src/finance/rates.json`) each have a source, the day they were checked and the day they
  apply from. What the agent writes under Kunskap in the Studio lies on top, so a new rate needs no code.
- **Answers** (`domain/src/knowledge/entries.json`) are our own words with a source, a day and how often to look again.
  `portal check` compares the sources with short quotes in `server/knowledge/quotes.json` and flags what has changed.
- **The calculators** count the month, what someone can afford, a sale and a move (`home-cost.ts`, `afford.ts`, `sale.ts`,
  `change.ts`). The web and the app use the same functions. What is written about a sale is never kept.
- **The guide** (`knowledge/guide.ts`) is the way through a purchase and a sale. It is made of the answers above, so a rule
  that is changed under Kunskap is changed there too. The words around them make no claims of their own.
- **Areas** (`domain/src/areas/areas.json`) hold public figures with place, period and source. They are never put in
  order by crime.
- **Documents** are read on the server, page by page. Names and addresses of board members are left out.
- **The association check** reads the key figures of the annual report and explains them. It gives no grade.

### The concierge

1. `boundOf` settles what it never does, before any AI is asked: the seller's lowest price, other clients, bids, promises.
2. `gather` finds the sources in code. The shelf holds only what this reader may see, so there is no secret to give away.
3. With `CONCIERGE_API_KEY`, the client's own yes and money left in the agent's monthly budget, an AI writes the answer
   from those sources. `guard.ts` withholds every sentence with a figure that no source holds.
4. Without any one of the three, the sources' own words are the answer.

The agent sees a talk only when the client has sent it. A client can download and delete it.

`packages/concierge/quality` holds 100 questions and 30 attacks written by someone who had not seen the code, and the last
measurement. `quality.test.ts` fails when the model, the instructions or the knowledge has changed since. The report there
now was made without the AI service, so **run `pnpm quality --run` before clients are let in**.

## Languages

Swedish pages live at `/…` and English ones at `/en/…`, from the two route folders `app/(sv)` and `app/en`. Both hold
only calls to `lib/pages/<page>.tsx`, so a page is written once. Each page has a module of its own: when they shared one,
every visitor fetched the scripts of the whole portal.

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
It needs `DATABASE_URL`, and is forgotten again afterwards. `e2e/guide.spec.ts` follows a rate, an area text, a budget and a
talk from the Studio to the client. `e2e/people.spec.ts` walks the whole way from invitation and QR
sign to a deleted account, on a slowed-down line.

## Private test link

`pnpm --filter @ljuset/web preview:build` packs the same pages into `apps/web/preview/dist`, a folder that needs no
server, and the rows of its data store into `.data/link`.

- The link declares `db` with the rules in `preview/parts.ts`, `assets`, `microphone`, `downloads`, `sample` and
  `dictation`. Declare them before new files that use them are put in.
- `sample` lets the concierge use the viewer's own Claude account, which asks first. The portal itself uses the key.
- `studio/*` holds the library and only the link's owner can read it. `shown/*` is what visitors read.
- The page itself writes `studio/own`, `studio/edits`, `studio/profile` and `shown/*`. Before a new snapshot is written,
  read those three rows, because they hold what the agent has done in the link since. Never write `studio/clients` and
  `studio/voice-*`: they are the agent's own trials with made-up clients.
- Set `LINK_ADDRESS` to the link's address when building, so that keys and QR codes point to it.

### Everything on GitHub Pages, open to everyone

The agent has said that Mäklarringen approves and wants it open (2026-12-28). `preview:pages` puts the website, the app on
trial and an overview with ticks and notes into `.data/pages`. The website opens at the address itself.

```bash
export LINK_ADDRESS=https://<owner>.github.io/<repository>/
pnpm --filter @ljuset/web preview:build
apps/mobile/demo/build.sh "$PWD/.data/app-portal.js" "$PWD/apps/web/preview/dist/media" "$PWD/.data/app" frame
pnpm --filter @ljuset/web preview:pages https://<owner>.github.io/<repository>/
```

- Two things are left out, and must stay out: the questions about the listings that the agent has still to settle, and the
  words of the associations' documents, which name private people. The figures from the annual reports are there.
- Nothing anyone writes leaves their browser (`preview/pages/host.ts`), there is no AI, and the forms say that nothing is sent.
- `preview/pages/minne.ts` finds the pictures someone has added again. `sw.js` and `prov/` only lead browsers away from
  the locked version that lay there for a day, and can go when nobody has it left.
- Pages shows the branch `main`, which holds the content of `.data/pages` and nothing of the code. What has been there stays
  in its history, also when a home is taken away. Push there only when the agent has asked for it.
- `packages/domain/src/demo` holds the made-up client that both the app on trial and this version begin with.
