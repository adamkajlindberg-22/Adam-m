# Fixtures

`private/` holds the imported listings: `store.json` (facts from the source) and nothing else. It is ignored by git.

The repository is public and the source has not yet approved reuse in writing, so facts, texts and pictures from
real listings stay out of version control. Fetch them with:

```bash
pnpm import:listings
```

Our own annotations (which picture shows which room, where rooms sit in the floor plan) live in
`packages/domain/src/listings/overrides/` and are checked in. They refer to the source by id only.

Tests use the made-up page in `maklarringen-page.ts`. It must never be shown in the portal.
