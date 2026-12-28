# What the stores ask for

`sv.json` and `en.json` hold the texts. A test keeps them within the limits of both stores.
Nothing here has been sent to a store. That takes Adam's own accounts at Apple and Google.

## Before the first upload

The app's id can never be changed after the first upload, so these come first:

- the name and the domain, and with them `bundleIdentifier`, `package` and the group of the widget in `app.json`
- `associatedDomains` (iOS) and `intentFilters` (Android) for that domain, so that a key opens the app and not the browser
- Adam's and Mäklarringen's decision on who is responsible for personal data, which takes the word draft off `/integritet`

## Choices

| | App Store | Google Play |
| --- | --- | --- |
| Category | Lifestyle | House & Home |
| Age | 4+ | Everyone |
| Price | Free, no purchases | Free, no purchases, no ads |
| Countries | Sweden | Sweden |
| Privacy | `https://<domain>/integritet` | the same |
| Delete an account | in the app under Konto | `https://<domain>/konto` |

## What the app collects

The same answers go into Apple's App Privacy and Google's Data safety. Nothing is used for tracking, sold or shared
for advertising, and there is no measuring code from anyone else in the app. Everything travels encrypted.

| Kind | What | Why | Tied to the person | Must it be given |
| --- | --- | --- | --- | --- |
| Contact info | name, e-mail, phone | the account, answers from Adam | yes | only to get a key |
| User content | questions, notes, pictures from viewings, receipts | what the client keeps in the app | yes | no |
| Financial info | amounts in the Home Book | what the client keeps in the app | yes | no |
| Identifiers | the phone's address for notifications | notifications | yes | no |
| Usage | saved homes, searches, viewings | what the app does | yes | no |

Shared: a question goes to Anthropic, outside the EU, only after a yes in the app. Name and contact details are not sent.
The place a picture was taken is removed before the picture leaves the phone. The calendar is only written to by the
phone's own form, so the app never asks to read it.

## Notes to the reviewer

Make a key with `pnpm --filter @ljuset/server portal reviewer`, and take the account away with `reviewer off` when the app
is out. Write the key in the notes and nowhere else. The account is made up, sees only what is already for sale, and is
part of no number that Adam or a seller is shown.

> The app is for the clients of one estate agent, who invites them in person. Everyone can see the homes in short without
> signing in. To see the rest, press Account, Sign in, Paste the link, with this link copied: [the key]
>
> The key opens as many times as you need. To see the viewing pass, open Viewing and press Take notes. It uses the camera
> and works in flight mode. The account is deleted under Account. Sign-in is by link or passkey; there are no passwords
> and no sign-in through another service.
