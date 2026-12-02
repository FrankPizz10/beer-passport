# Beer Passport App

The BeerPassport mobile app (iOS and Android), built with Expo SDK 58,
React Native 0.88, React 19, and TypeScript (strict). This branch line
(`release/2.0`) is the V2 relaunch foundation; `main` remains the V1 baseline.

## Prerequisites

- **Node.js 24** (pinned in `.nvmrc`; `nvm use` picks it up). Expo SDK 58
  supports Node 22.13+, 24.3+, or 26+ — this project standardizes on 24.
- **npm 10** (pinned via the `packageManager` field in `package.json`).
- For native builds: Xcode (iOS) or Android Studio (Android), **or** an
  [EAS](https://docs.expo.dev/eas/) account for cloud builds. Signing and
  store credentials are managed by EAS / Frank — never commit them.

## Setup (reproducible, from a clean checkout)

```bash
nvm use            # Node 24
npm ci             # install exactly from the committed package-lock.json
cp .env.example .env   # then fill in the values (see below)
```

### Environment variables

The app reads configuration from a local `.env` file through
`react-native-dotenv` (imported in code as `@env`; keys are declared in
`env.d.ts`). `.env` is **gitignored and must never be committed** —
`.env.example` lists the keys only. Ask Frank for the values (they are the
Firebase web config for the existing project, the API base URL, and the
environment name). With no `.env`, the app still bundles (values are
`undefined`), but sign-in and API calls will not work.

Set `EXPO_PUBLIC_ENV=DEV` and `EXPO_PUBLIC_FIREBASE_EMULATOR` to use the
local Firebase Auth emulator:

```bash
firebase emulators:start   # Auth emulator on port 9099 (see firebase.json)
```

## Running the app

This project uses a **development client** (it includes native modules that
Expo Go does not ship). Build and install the dev client once:

```bash
npx expo run:ios        # local iOS build (macOS + Xcode)
npx expo run:android    # local Android build
# or, via EAS:
eas build --profile development
```

Then start Metro and connect the installed dev client:

```bash
npx expo start
```

Other scripts:

```bash
npm run web          # web target via Metro
npm run typecheck    # tsc --noEmit
npm run lint         # eslint . (non-mutating)
```

## Checks (run before opening a PR)

```bash
npm ci
npx expo install --check   # dependency versions aligned with the SDK
npx expo-doctor            # project health checks
npm run typecheck
npm run lint
```

## Project layout

| Path | Contents |
|---|---|
| `App.tsx`, `index.ts` | App entry: navigation container, providers, root component registration |
| `screens/` | Route screens (React Navigation native-stack + bottom-tabs) |
| `Controllers/` | Context providers and screen controllers (auth, deep links, data) |
| `Models/` | API client (`Requests.ts`), data types (`SQLData.ts`), Firebase init (`firebase.tsx`) |
| `components/`, `Styles/`, `Constants/` | Shared components, style constants, asset exports |
| `assets/` | Brand assets (app icon, splash, logos) |
| `app.json` | Expo config: identity, scheme, EAS project, plugins |
| `eas.json` | EAS Build profiles: `development` (dev client), `preview`, `production` |

Native `ios/` and `android/` folders are **generated** (Continuous Native
Generation) and gitignored — configure native behavior in `app.json`, never
by editing generated projects.

## Branching

All V2 work targets **`release/2.0`** via pull request; `main` is the
preserved V1 baseline. See `AGENTS.md` for the full branching policy and
agent working rules.
