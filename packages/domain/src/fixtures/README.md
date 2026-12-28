# Fixtures

`private/` is ignored by git. It holds what `pnpm portal seed` reads besides the layer in the repository:

- `en.json`: English for the listings' texts, keyed by the Swedish sentence
- `questions.json`: what we ask the agent about each home

The repository is public and the source has not yet approved reuse in writing, so facts, texts and pictures from real
listings stay out of version control.

Our own annotations (which picture shows which room, where rooms sit in the floor plan) live in
`packages/domain/src/listings/overrides/` and are checked in. They refer to the source by id only.

Tests use the made-up page in `maklarringen-page.ts`. It must never be shown in the portal.
