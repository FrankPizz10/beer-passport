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

The app uses Expo's built-in environment handling. Configuration is read
in exactly one place, **`Constants/env.ts`**, which reads `EXPO_PUBLIC_*`
variables, validates them at startup (Zod), and exports a typed `config`
object. If a required value is missing or invalid, the app refuses to
start with an error naming the variable and the fix — there are no silent
`undefined` values. `.env.example` documents every variable (purpose,
required or optional, where to get it); copy it to `.env` for local
development. `.env` is **gitignored and must never be committed**.

> **Every `EXPO_PUBLIC_*` value is public.** Expo embeds these values in
> plain text in the compiled app bundle, where anyone can extract them.
> The Firebase values are project identifiers, not secrets. A privileged
> credential must never use the `EXPO_PUBLIC_` prefix or be placed in
> `.env`.

For EAS cloud builds, the same variables come from the matching **EAS
environment** (development / preview / production) in the Expo dashboard —
see `docs/environments-and-builds.md`, which also has the manual dashboard
setup checklist. `npm run test:config` runs the configuration scenario
tests (valid/missing/invalid values and the environment guards).

To use the local Firebase Auth emulator, set
`EXPO_PUBLIC_APP_ENV=development` and
`EXPO_PUBLIC_FIREBASE_EMULATOR=http://localhost:9099` in `.env`, then:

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
npm run test:config  # configuration validation scenarios
npm run test:api     # API client + query layer scenarios (mock transport)
npm run test:gate    # version-gate policy scenarios (fake Remote Config sources)
npm run test:auth    # auth lifecycle + deletion scenarios (mocked Firebase/transport)
```

### Build profiles (EAS)

`eas.json` defines three profiles, each bound to an EAS environment and an
update channel of the same name. Full details, the update/rollback
procedures, and the manual dashboard setup checklist are in
`docs/environments-and-builds.md`.

```bash
eas build --profile development   # dev client, internal distribution
eas build --profile preview       # internal testing build
eas build --profile production    # store submission build (auto-increments build number)
```

Cloud builds and OTA publishes require Frank's approval; do not run them
as part of routine development.

## Checks (run before opening a PR)

```bash
npm ci
npx expo install --check   # dependency versions aligned with the SDK
npx expo-doctor            # project health checks
npm run typecheck
npm run lint
npm run test:config        # configuration validation scenarios
npm run test:api           # API client + query layer scenarios
npm run test:gate          # version-gate policy scenarios
npm run test:auth          # auth lifecycle + deletion scenarios
```

## Project layout

| Path | Contents |
|---|---|
| `App.tsx`, `index.ts` | App entry: navigation container, providers, root component registration |
| `screens/` | Route screens (React Navigation native-stack + bottom-tabs) |
| `Controllers/` | Context providers and screen controllers (auth, deep links, data) |
| `Models/` | Legacy request helpers (`Requests.ts`, being migrated), data types (`SQLData.ts`), Firebase init (`firebase.tsx`) |
| `api/` | Typed API client, error taxonomy, TanStack Query client/provider, lifecycle + cache-isolation wiring (P0.3) |
| `auth/` | Session state model, profile loader, account deletion orchestration + wiring (P0.4) |
| `features/` | Domain features on the data layer: endpoint factories, query keys, hooks, mutations (`features/beers/` is the reference implementation) |
| `components/`, `Styles/`, `Constants/` | Shared components, style constants, asset exports; `Constants/env.ts` is the validated configuration module |
| `assets/` | Brand assets (app icon, splash, logos) |
| `app.json` + `app.config.ts` | Expo config: static identity/scheme/EAS project/plugins in `app.json`; environment-aware display name in `app.config.ts` |
| `eas.json` | EAS Build profiles: `development` (dev client), `preview`, `production`, each bound to an environment and update channel |
| `docs/` | `environments-and-builds.md`: environment/profile mapping, update and rollback procedures, dashboard setup checklist. `api-and-data.md`: API client usage, endpoint inventory, contract discrepancies, legacy migration plan. `auth-and-account-deletion.md`: session states, recovery behavior, deletion ordering and limitations. `version-gate.md`: Remote Config version policy |
| `scripts/` | `test-config.mjs`: configuration validation scenarios. `test-api.mjs`: API client + query layer scenarios. `test-gate.mjs`: version-gate scenarios. `test-auth.mjs`: auth lifecycle + deletion scenarios |

Native `ios/` and `android/` folders are **generated** (Continuous Native
Generation) and gitignored — configure native behavior in `app.json`, never
by editing generated projects.

## Branching

All V2 work targets **`release/2.0`** via pull request; `main` is the
preserved V1 baseline. See `AGENTS.md` for the full branching policy and
agent working rules.
