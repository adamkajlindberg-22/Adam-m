# The app

Expo and React Native. The rules, texts, colours and homes come from the same packages as the website, and the server
does the same checks for both.

| Path | What it is |
| --- | --- |
| `src/app` | The screens. Their addresses are the website's own, so that one link opens either |
| `src/pocket.ts` | What the app remembers without a signal, and what waits to be sent |
| `src/gateway` | The only way to data: the portal's server, or a made-up client for trials |
| `src/widgets`, `src/phone` | The widget, notices, calendar, camera and the small vibrations |
| `languages` | What the phone itself asks, in Swedish and English |
| `assets/make.mjs` | Draws all icons. Run it again after a change of colour |
| `store` | Texts and answers for the App Store and Google Play |
| `demo`, `e2e` | The app in a browser, for trials and tests |

## Settings

`EXPO_PUBLIC_PORTAL_URL` (`.env.example`) is the address of the website the app reads from. The server's side is in the
root `.env.example`:

| Setting | For |
| --- | --- |
| `APP_ID`, `APPLE_TEAM_ID` | Links that open the app on iPhone, passkeys and notices |
| `ANDROID_FINGERPRINTS` | The same on Android |
| `APNS_KEY`, `APNS_KEY_ID` | Notices to iPhone |
| `FCM_KEY` | Notices to Android |

Without the keys nothing is sent, and the rest of the app works.

## Without a signal

Homes, the viewing pass, notes and pictures are kept on the phone. What is done without a signal waits in a queue and is
sent in order when the signal is back. Signing out or deleting the account empties the phone.

## Build

The native projects are made from `app.json` and are not in git.

```bash
npx expo prebuild
```

`prebuild` rewrites the scripts in `package.json`; take that change back. An iPhone build needs a Mac with Xcode, and an
Android build the Android SDK. The id in `app.json` is a stand-in: settle the name and the domain before the first upload
to a store, because the id can never change afterwards. See `store/README.md`.

## Check

```bash
pnpm --filter @ljuset/mobile typecheck
npx vitest run apps/mobile
pnpm --filter @ljuset/mobile e2e
```

`e2e` runs the app in a browser on four screens with made-up homes. `apps/web/e2e/app.spec.ts` lets the app's own memory
and gateway talk to a real portal, with the signal going away and coming back. The camera, notices, the calendar, the
widget and vibration can only be tried in a phone.

## Trial version

`demo/build.sh <file that sets globalThis.PORTAL> <pictures> <where to> frame` packs the app into a folder that needs no
server. `preview:build` in `apps/web` writes the first two from the library: `.data/app-portal.js` and
`apps/web/preview/dist/media`. They hold the real homes, so the result belongs in a private link and never in git.

`demo/phone.sh <the same file> <the same pictures>` makes `dist/trial.apk`, the same trial to install on an Android phone.
It needs the Android SDK in `ANDROID_HOME` and Java 17 beside the one Gradle runs on. Set `KINDS=x86_64` for a simulated phone.
