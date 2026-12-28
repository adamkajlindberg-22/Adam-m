# Ljuset hemma

A private home portal for one estate agent: website now, iOS and Android app on the same foundation.

| Path | What it is |
| --- | --- |
| `apps/web` | The website (Next.js) |
| `apps/mobile` | The app's foundation (Expo) |
| `packages/domain` | Listings, reconciliation, sun and light, lending rules, leads. No framework code |
| `packages/design` | Colours for four lights, type and motion, shared by web and app |
| `packages/i18n` | All texts and number formats, Swedish and English |
| `tools/import` | Fetches the agent's own listings and pictures |
| `tools/map` | Builds the map layers from Overture Maps and ESA WorldCover |

## Start

```bash
pnpm install
pnpm import:listings
pnpm dev
```

`import:listings` stores the listings and our own copies of the pictures. They are **not in git**: the source has
not yet given its written consent, and this repository is public. Without an import the site shows designed empty
pages and never made-up homes.

## How listings work

1. `ListingSource` is the only door in. Today it reads the public pages; the real system connection replaces that
   one file.
2. `reconcile` compares with what is stored. A listing that disappears is hidden and flagged, never deleted.
3. The agent's own edits live in `packages/domain/src/listings/overrides` and always win over the source. The import
   never writes there.
4. `forPublicFeed` strips homes that are exclusive to the portal.

A fact the source does not give is left out, and the page then has no field for it.

## Languages

Swedish pages live at `/…` and English ones at `/en/…`, from the two route folders `app/(sv)` and `app/en`. Both hold
only calls to `lib/pages.tsx`, so a page is written once.

- The portal's own words: `packages/i18n/src/{sv,en}.ts`. A missing English word is a type error.
- Our own captions for listings: `packages/domain/src/listings/overrides/en.json`.
- The listings' texts: `packages/domain/src/fixtures/private/en.json`, not in git for the same reason as the listings.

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

`e2e` runs every page on four screen sizes with accessibility rules, keyboard, calculator, floor plan and map.

## Private test link

`pnpm --filter @ljuset/web preview:build` packs the same pages into `apps/web/preview/dist`, a folder that needs no
server.
