# Beer Passport App

The BeerPassport mobile app (iOS and Android), built with Expo SDK 58,
React Native 0.88, React 19, and TypeScript (strict). This branch line
(`release/2.0`) is the V2 relaunch foundation; `main` remains the V1
baseline.

**Start here:** [`docs/architecture.md`](docs/architecture.md) explains
the folder ownership, provider order, and state boundaries.
[`AGENTS.md`](AGENTS.md) holds the working rules (branching, secrets,
scope). This README is the setup and commands reference.

## Prerequisites

- **Node.js 24** (pinned in `.nvmrc` and `engines`; `nvm use` picks it
  up) and **npm 10** (pinned via the `packageManager` field).
- For local native builds: Xcode (iOS) or Android Studio (Android).
  Cloud builds run through EAS, which is **not currently restored**
  (see "Known blockers"); signing and store credentials are managed
  by EAS / Frank and are never committed.
- **Firebase native config files** (not in git): the development
  client includes native Firebase modules (Remote Config), so a
  local native build needs `GoogleService-Info.plist` (iOS) and
  `google-services.json` (Android) for the existing BeerPassport
  Firebase project, placed at the repo root. They are gitignored;
  get them from Frank or the Firebase console (Project settings →
  Your apps). Do not create a new Firebase project, and never commit
  these files. In EAS builds they are supplied as file environment
  variables (see `docs/environments-and-builds.md`).

## Setup (reproducible, from a clean checkout)

```bash
nvm use                # Node 24
npm ci                 # install exactly from the committed package-lock.json
cp .env.example .env   # then fill in the values (see below)
```

### Environment variables

Configuration is read in exactly one place, **`Constants/env.ts`**,
which reads `EXPO_PUBLIC_*` variables, validates them at startup
(Zod), and exports a typed `config` object. A missing or invalid
required value refuses startup with an error naming the variable and
the fix — there are no silent `undefined` values. `.env.example`
documents every variable (purpose, required or optional, where to get
it); copy it to `.env` for local development. `.env` is **gitignored
and must never be committed**.

| Variable                           | Required                            | Where it comes from                                                                                                                                                                                                           |
| ---------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_APP_ENV`              | No (defaults to `development`)      | `eas.json` per build profile; set manually for local runs                                                                                                                                                                     |
| `EXPO_PUBLIC_API_URL`              | Yes                                 | Frank / the backend deployment for the environment                                                                                                                                                                            |
| `EXPO_PUBLIC_PRODUCTION_API_URL`   | No (recommended outside production) | Same as above; guard value only — the app never sends requests to it                                                                                                                                                          |
| `EXPO_PUBLIC_API_KEY`              | Yes                                 | Firebase console → Project settings → Your apps → Web app config                                                                                                                                                              |
| `EXPO_PUBLIC_AUTH_DOMAIN`          | Yes                                 | Same Firebase web app config                                                                                                                                                                                                  |
| `EXPO_PUBLIC_PROJECT_ID`           | Yes                                 | Same Firebase web app config                                                                                                                                                                                                  |
| `EXPO_PUBLIC_STORAGE_BUCKET`       | Yes                                 | Same Firebase web app config                                                                                                                                                                                                  |
| `EXPO_PUBLIC_MESSAGE_SENDER_ID`    | Yes                                 | Same Firebase web app config                                                                                                                                                                                                  |
| `EXPO_PUBLIC_APP_ID`               | Yes                                 | Same Firebase web app config                                                                                                                                                                                                  |
| `EXPO_PUBLIC_MEASUREMENT_ID`       | No                                  | Same Firebase web app config                                                                                                                                                                                                  |
| `EXPO_PUBLIC_FIREBASE_EMULATOR`    | No                                  | Local only, e.g. `http://localhost:9099` (see below)                                                                                                                                                                          |
| `EXPO_PUBLIC_EXPO_PROJECT_ID`      | Yes                                 | Expo dashboard / `app.json` EAS project                                                                                                                                                                                       |
| `EXPO_PUBLIC_SENTRY_DSN`           | No                                  | Sentry project `frank-pizzella/beer-passport-mobile`; unset = monitoring disabled. Wiring it into EAS waits on EAS restoration (P0.6 follow-up)                                                                               |
| `EXPO_PUBLIC_ANALYTICS_ENABLED`    | No                                  | Firebase Analytics on/off flag (P0.11): `false` disables collection in every build, `true` enables it even in development (DebugView override); unset = on in preview/production, off in development. See `docs/analytics.md` |
| `EXPO_PUBLIC_CRASH_TEST`           | No                                  | Local development only; refused in preview/production builds (P0.6)                                                                                                                                                           |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | No (required for Google sign-in)    | Firebase Console → Authentication → Google provider (the **web** OAuth client ID; a public identifier, not a secret). Unset = Google button disabled, all other sign-in methods unaffected (P0.9)                             |

> **Every `EXPO_PUBLIC_*` value is public.** Expo embeds these values
> in plain text in the compiled app bundle, where anyone can extract
> them. The Firebase values are project identifiers, not secrets. A
> privileged credential must never use the `EXPO_PUBLIC_` prefix or be
> placed in `.env`.

For EAS cloud builds, the same variables come from the matching **EAS
environment** (development / preview / production) in the Expo
dashboard — see `docs/environments-and-builds.md`, which also has the
manual dashboard setup checklist. `npm run test:config` runs the
configuration scenario tests (valid/missing/invalid values and the
environment guards).

To use the local Firebase Auth emulator, set
`EXPO_PUBLIC_APP_ENV=development` and
`EXPO_PUBLIC_FIREBASE_EMULATOR=http://localhost:9099` in `.env`. The
simulator runner starts it automatically; you do not need a separate
emulator terminal.

The Auth Emulator listens on port `9099`. Its local Emulator UI uses port
`4000` when available; if that port is taken, the simulator runner selects an
available port through `4100` and prints the URL.

## Running the app

This project uses **Continuous Native Generation** (`ios/` and
`android/` are generated by `npx expo prebuild` and gitignored —
never edit them by hand) and a **development client** (it includes
native modules that Expo Go does not ship). Build and install the dev
client once:

```bash
npx expo run:ios        # local iOS build (macOS + Xcode)
npm run ios:simulator  # build/install on an available iPhone simulator
npm run ios:simulator:test # authenticated local UI testing
npx expo run:android    # local Android build
# or, via EAS (not currently restored):
eas build --profile development
```

`npm run ios:simulator` also starts Metro and opens the installed development
client automatically. Leave that terminal running while you use the app; press
Ctrl+C to stop the services it started. If a healthy Metro server from the
same checkout is already listening on port 8081, the runner reconnects the
simulator to it and leaves that server running. If another checkout or an
unrecognized process owns that port, the runner reports the conflict instead
of starting another Metro on a different port.

Both simulator launch commands run the same dependency preflight before
starting Docker or Firebase. It checks `package.json`, `package-lock.json`,
and installed top-level package versions; when only `node_modules` is stale,
it reconciles from the existing lockfile without saving or regenerating it.
It checks the generated iOS project signature, CocoaPods' `Manifest.lock`,
`Podfile.lock`, and a fingerprint of local podspec sources and package metadata.
When these inputs change or the sandbox is stale, `pod install --no-repo-update`
resolves the dependencies in the normal Podfile context. Package or pod synchronization errors stop the
launcher with diagnostics before emulator services start. The native build
signature excludes JavaScript source files, so JavaScript-only edits reuse the
existing native build; changes to native config, podspecs, Pods, or Swift
package resolution invalidate the affected layer.

If the Node version in `.nvmrc` is installed with nvm, the runner selects it
automatically. If Xcode's cached Firebase packages are incomplete, the runner
uses a fresh build cache; the first rebuild can take several minutes.

The runner prints the checkout path and Git branch it is using. Git worktrees
are separate working directories: changes made in one do not automatically
appear in another. To run the code in your usual checkout, start the command
from `/Users/fpizz/Documents/ChatGPT/BeerPassport/beer-passport`. If Codex
worked in another worktree, review and merge its changes into the branch in
your usual checkout before expecting them to appear there.

### Local API + iPhone Simulator

The local backend uses Docker Compose with PostgreSQL and synthetic catalog
fixtures; it does not read production secrets or production catalog data. In
the default local configuration, the simulator runner starts the API and
database with Docker Compose if they are not already responding. Start Docker
Desktop first. It looks for the backend in
`~/SoftwareProjects/BeerPassport/Backend/beer-passport-server`; set
`BEERPASSPORT_BACKEND_DIR` if your backend checkout is elsewhere. The Compose
startup builds the local image, runs database migrations, and seeds local data.
The containers remain running after the simulator command exits.

You can also start the API and database in the backend repository yourself:

```bash
docker compose -f docker-compose.local.yml up --build -d
```

`npm run ios:simulator` starts Firebase Auth Emulator if it is not already
running and seeds it with four synthetic accounts, creating their matching
local API profiles. The Firebase Emulator UI runs alongside it. The script
uses port 4000 when available and selects the next free port through 4100 when
another process already owns it. When this script starts the emulator, it
imports and saves account data in the ignored `.firebase/auth-emulator-data/`
directory, then stops the emulator and saves data when you press Ctrl+C. An
Auth Emulator that was already running is left alone; the script locates its
UI by checking the UI config endpoint for the expected Firebase project.

Use any of these seeded accounts to sign in:

| Email                     | Password                |
| ------------------------- | ----------------------- |
| `alex@beerpassport.test`  | `LocalBeerPassport123!` |
| `jamie@beerpassport.test` | `LocalBeerPassport123!` |
| `casey@beerpassport.test` | `LocalBeerPassport123!` |
| `riley@beerpassport.test` | `LocalBeerPassport123!` |

These credentials work only with the local Auth Emulator.

For authenticated UI work, use the deterministic test workflow and Maestro
smoke flow. It automatically signs into a selected seeded account, replaces
any stale restored account, and only reports readiness after the normal
authenticated `/api/userbyuid` request loads the matching backend profile:

```bash
npm run ios:simulator:test
maestro test .maestro/authenticated-ios.yaml
# Select another seeded account:
IOS_SIMULATOR_TEST_ACCOUNT=casey npm run ios:simulator:test
```

The default account is `alex`. The runner reuses healthy local Docker, Auth
Emulator, simulator, and same-checkout Metro services. A running Metro server
is reused only when it was started in test mode for the selected account;
otherwise the runner stops with instructions to restart it using this command.
The app waits for a fresh emulator sign-in and a matching authenticated backend
profile before mounting Home queries or reporting readiness. Test mode requires development builds,
the local API on port 3000, and Auth Emulator on port 9099, and is rejected for
preview/production configuration. For login, provider, or authentication-flow
testing use `npm run ios:simulator` and sign in through the UI.

Worktrees can share ignored local settings through
`.git/beerpassport-local.env` in the common Git directory when no checkout-local
`.env` exists. Keep this file private and local; it is never committed.

### Frank and Codex on separate iPhones

Use two checkouts when Codex is working on a feature: Frank's checkout must
match the fetched `origin/release/2.0`, and Codex uses the feature checkout.
Both need the normal local configuration and dependencies. Select devices by
UDID, not name; list them with `xcrun simctl list devices available`.
The example IDs below are this workstation's iPhone 18 Pro Max and 17e;
replace them if your inventory differs.

For a separate release checkout, run these once from the hub. The link
shares the existing ignored local configuration without committing it:

```bash
export MOBILE_SOURCE=/Users/fpizz/SoftwareProjects/BeerPassport/Frontend/beer-passport
export BP_MOBILE_ROOT=/Users/fpizz/SoftwareProjects/BeerPassport/Frontend/beer-passport-frank-release
git -C "$MOBILE_SOURCE" fetch origin release/2.0
git -C "$MOBILE_SOURCE" worktree add --detach "$BP_MOBILE_ROOT" origin/release/2.0
ln -s "$MOBILE_SOURCE/.env" "$BP_MOBILE_ROOT/.env"
./bp exec mobile -- npm ci
```

After later merges, stop the release launcher, fetch again and update the
clean release checkout with `git -C "$BP_MOBILE_ROOT" switch --detach origin/release/2.0`.
Keep the feature checkout selected in the Codex terminal.

Start the local stack and Auth Emulator in separate terminals. The shared
stack command can migrate and seed the existing local database; inspect
`./bp services` and `./bp status` first. Borrow an existing compatible
stack instead of restarting it.

```bash
# From ProjectHub/beer-passport-project
./bp up shared
./bp exec mobile -- ./node_modules/.bin/firebase emulators:start --only auth --project beerpassport-b31d8 --config firebase.json
# Once both are ready, from the same hub:
docker compose -p beerpassport-local -f ../../Backend/beer-passport-server/docker-compose.local.yml exec -T api node scripts/seed-local-users.js >/dev/null
```

For Frank, set `BP_MOBILE_ROOT` to the absolute release checkout path when
it differs from the hub default. Fetch the release head before launching.
Keep the launcher terminal open; Ctrl+C stops its own Metro.

```bash
IOS_SIMULATOR_OWNER=frank IOS_SIMULATOR_UDID=76E1E706-4E47-46D1-A0F6-5BE19F48C763 IOS_SIMULATOR_TEST_ACCOUNT=alex ./bp exec mobile -- npm run ios:simulator:test
```

For Codex, set `BP_MOBILE_ROOT` to the feature checkout. Keep this launcher
open in another terminal, then run verification with the same environment
in a third terminal:

```bash
export IOS_SIMULATOR_OWNER=codex
export IOS_SIMULATOR_UDID=E8C8A946-8C8F-4BBB-A3EF-8E4F3C09CEEA
export IOS_SIMULATOR_TEST_ACCOUNT=jamie
./bp exec mobile -- npm run ios:simulator:test
# In another terminal, export the same variables first:
./bp verify mobile --resume
```

Frank uses Metro 8081 and Alex; Codex uses Metro 8082 and Jamie. Frank can
also use `ios:simulator` for manual sign in. Each launcher reserves its
device and checks Metro identity, checkout revision, configuration and
account. Codex has a separate native cache. Paired launchers require the
shared services to be running and never seed or stop them. Stop each
launcher in its own terminal before stopping shared services. The hub
manages only one mobile session, so use `bp exec mobile` for the second
launcher rather than replacing the hub's managed session.

From the mobile checkout, capture a settled screen on the Codex device after
navigating to it with the Beer Detail Maestro flow:

```bash
python3 scripts/capture-ios-screen.py --owner codex --udid "$IOS_SIMULATOR_UDID" --text "Local Demo IPA" --appearance light --output /tmp/beer-detail-day.png
xcrun simctl ui "$IOS_SIMULATOR_UDID" appearance dark
python3 scripts/capture-ios-screen.py --owner codex --udid "$IOS_SIMULATOR_UDID" --text "Local Demo IPA" --appearance dark --output /tmp/beer-detail-night.png
```

The helper checks the lease and reads text from two consecutive primary
display captures. It refuses to overwrite a file. Earlier splash captures
in D3f were inconsistent with the accessibility hierarchy; the cause
remains unconfirmed. If capture fails, inspect the device and rerun the
screen flow before trying again. Restore the device's previous appearance
when finished. If a launcher was interrupted and left a lease, inspect the
recorded PID first; `scripts/ios-device-owner.py reconcile UDID OWNER - CHECKOUT`
only removes that checkout's lease when the PID no longer exists.

DeviceHub can display devices when installed. If the selected Xcode lacks
Simulator.app, the launcher continues headlessly with CoreSimulator.
Repair the selected Xcode installation through its distributor if the
graphical Simulator is required; changing Xcode or installing components
requires the owner's approval.

Run the app with:

```bash
nvm use
npm run ios:simulator
```

The simulator script uses an ad hoc local signature, so it does not require an
iOS development certificate. It starts Metro and opens the development client
for you; keep the command running while testing. Set `IOS_SIMULATOR_NAME` to
target a different installed simulator. Push notification registration is
skipped on simulators; it runs on physical devices. CocoaPods must be installed
for the first native prebuild.

By default the runner prefers iPhone 18 Pro Max, then a booted iPhone or the
first available iPhone if that model is not installed. An explicitly selected
`IOS_SIMULATOR_NAME` must match an available device.

The ignored local `.env` should use `EXPO_PUBLIC_APP_ENV=development`,
`EXPO_PUBLIC_API_URL=http://127.0.0.1:3000`, and
`EXPO_PUBLIC_FIREBASE_EMULATOR=http://127.0.0.1:9099`. The iOS native build
also needs the existing project's `GoogleService-Info.plist` at the repo
root; it is ignored by Git and must not be committed. The named simulator
requires a matching iOS runtime installed in Xcode.

### Build profiles (EAS)

`eas.json` defines three profiles (`development`, `preview`,
`production`), each bound to an EAS environment and an update channel
of the same name. Full details, update/rollback procedures, and the
dashboard setup checklist are in `docs/environments-and-builds.md`.
Cloud builds and OTA publishes require Frank's approval; do not run
them as part of routine development.

## Checks (run before opening a PR)

Everything below is a gate. There are no exempt directories: lint and
format cover the whole maintained tree, and the full battery is what
CI runs (see `docs/ci-and-testing.md`).

```bash
npm ci
npx expo install --check   # dependency versions aligned with the SDK
npx expo-doctor            # project health checks (20/20)
npm run typecheck          # tsc --noEmit (strict)
npm run lint               # eslint . --max-warnings 0: zero errors, zero warnings
npm run format:check       # prettier over the whole maintained tree
npm test                   # every suite below, chained
npx expo export --platform android   # bundle smoke (also run for ios)
```

| Suite            | Command                   | What it covers                                                                                                                                      |
| ---------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Config scenarios | `npm run test:config`     | Env/build configuration validation (node, `scripts/`)                                                                                               |
| API scenarios    | `npm run test:api`        | Typed API client + query layer against a mock transport                                                                                             |
| Gate scenarios   | `npm run test:gate`       | Version-gate policy against fake Remote Config sources                                                                                              |
| Auth scenarios   | `npm run test:auth`       | Auth lifecycle + account deletion, mocked Firebase                                                                                                  |
| Links scenarios  | `npm run test:links`      | Deep-link pipeline + association-file config                                                                                                        |
| Monitoring       | `npm run test:monitoring` | Scrubbing, classification, boundaries, gate telemetry, network recovery                                                                             |
| Analytics        | `npm run test:analytics`  | Closed event taxonomy, parameter scrubbing, disabled/no-op behavior, screen dedupe, enabled policy, native-transport degradation (node, `scripts/`) |
| Jest render/hook | `npm run test:jest`       | jest-expo + RNTL tests in `__tests__/` (gate UI, provider composition, hooks, screens)                                                              |

## Project layout

| Path                         | Contents                                                                                                                                                                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`, `App.tsx`        | Entry: monitoring + analytics init, root registration; `App` joins providers and navigator                                                                                                                                                            |
| `app/`                       | Composition: `AppProviders` (provider tree), `RootNavigator` (route table), `navigationTypes`                                                                                                                                                         |
| `features/<domain>/`         | Domain screens and hooks: `auth`, `home`, `account`, `catalog`, `search`, `collections`, `social`, `library`, plus `beers` (data-layer reference)                                                                                                     |
| `api/`                       | Typed API client, error taxonomy, TanStack Query client/provider, schemas, cache isolation, frozen `legacyRequests.ts`                                                                                                                                |
| `auth/`                      | Firebase init (`firebase.tsx`), session model, profile loader, `AuthContext` provider, account deletion                                                                                                                                               |
| `versionGate/`               | Remote Config version gate (P0.3a)                                                                                                                                                                                                                    |
| `deepLinks/`                 | The single typed deep-link pipeline (P0.5)                                                                                                                                                                                                            |
| `monitoring/`                | Error reporting (scrubbed/classified), error boundaries, connectivity (P0.6)                                                                                                                                                                          |
| `analytics/`                 | Firebase Analytics (P0.11): closed event taxonomy, scrubbing, client, transports; the only module importing the Analytics SDK                                                                                                                         |
| `theme/`                     | Styling boundary (P0.10): primitive palette, token scales, semantic light/dark themes, the selection provider; legacy colors/styles kept for unmigrated screens                                                                                       |
| `components/`                | Shared UI: the design-system primitives (`Button`, `AppText`, `Card`) plus shared components (`Badge`, `SimpleCard`)                                                                                                                                  |
| `shared/`                    | Cross-feature pure helpers (`utils.ts`)                                                                                                                                                                                                               |
| `Constants/`                 | `env.ts` — the validated configuration module (the only place config is read)                                                                                                                                                                         |
| `types/`                     | Shared types; `models.ts` holds the legacy API payload types                                                                                                                                                                                          |
| `assets/`                    | Brand assets (app icon, splash, logos)                                                                                                                                                                                                                |
| `app.json` + `app.config.ts` | Expo config: static identity/scheme/EAS project/plugins; environment-aware display name                                                                                                                                                               |
| `eas.json`                   | EAS Build profiles, each bound to an environment and update channel                                                                                                                                                                                   |
| `docs/`                      | `architecture.md` (structure + rules), `ci-and-testing.md`, and the runbooks: `environments-and-builds.md`, `api-and-data.md`, `auth-and-account-deletion.md`, `version-gate.md`, `deep-links.md`, `error-monitoring-and-recovery.md`, `analytics.md` |
| `scripts/`, `__tests__/`     | Plain-node scenario suites; Jest/RNTL tests                                                                                                                                                                                                           |

Native `ios/` and `android/` folders are **generated** (Continuous
Native Generation) and gitignored — configure native behavior in
`app.json`, never by editing generated projects.

## Known blockers: verified vs unverified

Verified in this environment (and in CI): all scenario and Jest
suites, strict typecheck, zero-finding lint, repo-wide format check,
Expo dependency alignment and doctor, and Android/iOS JS bundle
exports.

**Not yet verified anywhere** (do not claim otherwise):

- **Native builds and on-device behavior.** No dev-client build has
  run on a device or simulator for the V2 line; native-module
  behavior (Sentry, Remote Config, Analytics) is verified only to
  the JS layer. Firebase Analytics DebugView / production delivery
  still needs a rebuilt binary and the console steps in
  `docs/analytics.md`.
- **Maestro smoke / device evidence.** The launch flows and manual
  workflow exist but are **held** pending the EAS/build-configuration
  restoration follow-up; the runtime fix for the smoke workflow is
  deliberately not in scope until then. See
  `docs/ci-and-testing.md`.
- **EAS** is not restored: no EAS builds, no OTA publishes, and the
  Sentry DSN is not wired into EAS environments yet (the Sentry
  project exists). These are owner-gated follow-ups, tracked in
  `docs/error-monitoring-and-recovery.md` and
  `docs/environments-and-builds.md`.

## Branching

All V2 work targets **`release/2.0`** via pull request; `main` is the
preserved V1 baseline. See `AGENTS.md` for the full branching policy
and agent working rules.
