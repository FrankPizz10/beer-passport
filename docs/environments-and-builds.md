# Environments, builds, and updates

How BeerPassport's configuration, EAS build profiles, environments, and OTA
updates fit together (established in P0.2). Read this before changing
`eas.json`, `app.config.ts`, `Constants/env.ts`, or `.env.example`.

## Environments and build profiles

There are three environments. Each EAS build profile is bound to exactly
one environment and one update channel, and stamps the build with
`EXPO_PUBLIC_APP_ENV` so the app always knows which environment it belongs
to.

| EAS profile   | EAS environment | Update channel | `EXPO_PUBLIC_APP_ENV` | Distribution          | Purpose                                   |
| ------------- | --------------- | -------------- | --------------------- | --------------------- | ----------------------------------------- |
| `development` | development     | development    | development           | Internal (dev client) | Day-to-day development on a device        |
| `preview`     | preview         | preview        | preview               | Internal              | Internal testing builds                   |
| `production`  | production      | production     | production            | Store                 | App Store / Google Play submission builds |

Rules that keep the environments isolated:

- **Identifiers never change.** iOS bundle ID `com.beerpassport`, Android
  package `com.frank_pizz10.beerpassport`, scheme, slug, and EAS project ID
  are identical in every environment (verified with
  `npx expo config --type public` per environment). Only the display name
  gets a suffix in development/preview ("Beer Passport (preview)"), set by
  `app.config.ts`.
- **Each environment has its own variables.** In EAS cloud builds, values
  come from the profile's EAS environment (Expo dashboard). Locally, they
  come from `.env`. The development and preview EAS environments must also
  set `EXPO_PUBLIC_PRODUCTION_API_URL` (see the guard below).
- **Channels are per-profile.** A build only ever receives updates
  published to its own channel (details under "Updates" below).

## Environment variables and the config module

- All runtime configuration is read in exactly one place:
  **`Constants/env.ts`**. It reads `EXPO_PUBLIC_*` variables, validates
  them with Zod at startup, and exports a typed `config` object. Missing or
  invalid values throw an actionable error naming the variable and the fix
  — there are no silent `undefined` values. Run `npm run test:config` for
  the scenario tests (valid dev/prod, missing variable, invalid URL,
  invalid environment name, and the guards below).
- **Every `EXPO_PUBLIC_*` value is public.** Expo embeds these values in
  plain text in the compiled bundle; anyone with the app can extract them.
  The Firebase web config values are project identifiers and are safe to
  ship this way. A privileged credential (server secret, signing key,
  service-account key, database password, private token) must **never**
  use the `EXPO_PUBLIC_` prefix or be placed in `.env`, `eas.json`, or any
  committed file. Server-side secrets belong in EAS environment variables
  _without_ the prefix (visible only to build jobs that need them) or in
  the backend's own secret store.
- `.env.example` documents every variable: purpose, whether it is required,
  and where to get it. `.env` itself is gitignored.

### The production guard (and its limits)

`Constants/env.ts` refuses to start when:

- a **development or preview** build's `EXPO_PUBLIC_API_URL` has the same
  origin as `EXPO_PUBLIC_PRODUCTION_API_URL` (so non-production builds
  cannot accidentally target production services);
- a **production** build's API URL is a local address (localhost,
  127.0.0.1, 10.0.2.2);
- the **Firebase emulator** URL is set in any environment other than
  development.

This guard is a seatbelt against accidental misconfiguration, not a
security boundary: client configuration ships with the app and can be
modified by whoever holds the device. Real protection of production data
lives server-side (API authentication and authorization). The guard also
only knows the production origin if `EXPO_PUBLIC_PRODUCTION_API_URL` is
set — that is why the manual setup checklist below includes setting it in
the development and preview EAS environments.

## App version management

- `eas.json` sets `cli.appVersionSource: "remote"`: build numbers
  (`versionCode` / `buildNumber`) are stored and managed by EAS, not in
  the repo. The `production` profile sets `autoIncrement: true`, so each
  production build bumps the build number remotely.
- The user-facing version (`expo.version`, currently `1.0.12`) is a
  deliberate manual edit in `app.json`; `package.json`'s version is kept
  equal to it for tidiness but is not used by builds.

## Updates (EAS Update)

Configuration (in `app.json`, resolved per build):

- `updates.url` points at the EAS project
  (`https://u.expo.dev/451c62c3-…`).
- `runtimeVersion` uses the **`fingerprint`** policy: the runtime version
  is a hash of everything that affects the native layer. Any native change
  produces a new runtime version, so an update can only ever land on
  builds whose native code is identical in the respects that matter.

### Native build vs OTA update

| Change                                                                                                            | Delivery                                                                                               |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| JS/TS code, styles, copy, images imported by JS                                                                   | OTA update                                                                                             |
| `EXPO_PUBLIC_*` values baked at bundle time                                                                       | OTA update (they are inlined into the JS bundle; republishing the update with new values changes them) |
| New or upgraded native module / Expo SDK upgrade                                                                  | **New native build**                                                                                   |
| `app.json` / `app.config.ts` changes that affect native config (plugins, permissions, icons, splash, identifiers) | **New native build**                                                                                   |
| `eas.json` build profile changes                                                                                  | **New native build** (applies at build time)                                                           |

> **P0.9 rebuild requirement:** Google and Apple sign-in add native
> modules (`@react-native-google-signin/google-signin`,
> `expo-apple-authentication`, `expo-crypto`) and native config
> (the Google plugin, the Apple plugin, and the Sign In with Apple
> entitlement). **They require a NEW development-client / binary
> build and cannot ship via OTA.** Existing dev clients do not
> contain these modules; the app detects that and simply leaves the
> provider buttons unavailable until the rebuild. The native
> Firebase config files (`google-services.json`,
> `GoogleService-Info.plist`) must be refreshed from the consoles
> after any provider or OAuth-client change (see the checklist in
> `docs/auth-and-account-deletion.md`) and supplied through the EAS
> file environment variables before rebuilding; the iOS reversed
> client ID URL scheme is read from `GoogleService-Info.plist` at
> prebuild time, so a stale plist silently breaks Google sign-in on
> iOS.
>
> **P0.11 rebuild requirement:** Firebase Analytics adds a native
> module (`@react-native-firebase/analytics`) and native config
> (the analytics config plugin, and the `firebase.json` analytics
> keys). **It requires a NEW development-client / binary build and
> cannot ship via OTA.** Existing dev clients do not contain the
> module; the analytics client detects that and stays disabled
> until the rebuild. The native Firebase config files
> (`google-services.json`, `GoogleService-Info.plist`) are unchanged
> — the same files the `@react-native-firebase/app` plugin already
> consumes carry the Analytics config. See `docs/analytics.md`.

### Channel isolation: why preview updates cannot reach production

A build requests updates by **channel + runtime version**. Production
builds are built with the `production` profile, which sets
`channel: "production"`; preview builds use `channel: "preview"`. An update
published to the preview channel is only ever served to builds asking for
the preview channel, and the fingerprint runtime version must also match.
There is no configuration in which a preview update is offered to a
production build. (Development builds are the deliberate exception: the dev
client can load any channel for testing, which is why development builds
are never distributed outside the team.)

### Promotion, rollback, recovery

- **Promotion:** publish to `preview` first
  (`eas update --branch preview --message "..."`), verify on preview
  builds, then republish the same change to `production`
  (`eas update --branch production --message "..."`). Channel names map to
  branches of the same name in this project's setup.
- **Rollback:** `eas update --branch <channel> --message "..."` after
  using `eas update:list` / the dashboard to identify the last good update
  group, or use the dashboard's "Republish" on the last good update, or
  `eas update:rollback` where available. A rollback is itself an update:
  it only reaches builds with a matching channel and runtime version.
- **Recovery from a bad native build:** OTA cannot fix native defects.
  Ship a new native build with an incremented build number (production
  profile, `autoIncrement`) through the stores.
- **Do not publish updates from feature branches by default** (see
  AGENTS.md). Publishing is a deliberate, owner-approved action.

> No updates were published while establishing this configuration (P0.2);
> the commands above are documented procedure, not a log.

## Repository configuration vs manual Expo dashboard setup

**In the repo (done, committed):** `eas.json` profiles/channels/env
stamping, `app.config.ts` environment behavior, `app.json` updates and
runtime policy, `Constants/env.ts` validation and guards, `.env.example`,
this document.

**Manual steps only Frank can do (Expo dashboard / EAS):**

- [ ] Create the three EAS environments (`development`, `preview`,
      `production`) for the project if they do not already exist
      (expo.dev → project → Environment variables).
- [ ] In **each** EAS environment, set the environment's variables:
      `EXPO_PUBLIC_API_URL` (that environment's API), the Firebase web
      config values (`EXPO_PUBLIC_API_KEY`, `EXPO_PUBLIC_AUTH_DOMAIN`,
      `EXPO_PUBLIC_PROJECT_ID`, `EXPO_PUBLIC_STORAGE_BUCKET`,
      `EXPO_PUBLIC_MESSAGE_SENDER_ID`, `EXPO_PUBLIC_APP_ID`, optional
      `EXPO_PUBLIC_MEASUREMENT_ID`), and `EXPO_PUBLIC_EXPO_PROJECT_ID`.
      Values differ per environment only where the backend/Firebase setup
      actually differs; never paste production values into the development
      or preview environments.
- [ ] (P0.9) For Google sign-in, set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
      in each EAS environment to that environment's Firebase project's
      **web** OAuth client ID (Firebase Console → Authentication →
      Google provider / Google Cloud Credentials). It is a public
      identifier, not a secret; without it the Google button is
      disabled and everything else works. Also refresh the
      `google-services.json` / `GoogleService-Info.plist` file
      environment variables after enabling the provider (new OAuth
      clients change those files).
- [ ] In the **development** and **preview** environments only, also set
      `EXPO_PUBLIC_PRODUCTION_API_URL` to the production API base URL so
      the startup guard can refuse production targets there.
- [ ] (P0.11) Firebase Analytics needs no new EAS variable: collection
      follows the build by default (on in preview/production, off in
      development). Only set `EXPO_PUBLIC_ANALYTICS_ENABLED` if
      collection must be forced on (`true`, the DebugView override for
      a dev client) or off (`false`, the kill-switch) in an
      environment. See `docs/analytics.md`.
- [ ] Confirm the update channels exist (`development`, `preview`,
      `production`). EAS creates a channel when a build or update first
      references it; if a channel is missing, create it with
      `eas channel:create <name>` or in the dashboard.
- [ ] Confirm signing credentials are present and valid for the production
      profile (EAS-managed credentials from the P0.1/V1 setup; verify in
      the dashboard under Credentials). Do not regenerate them as part of
      routine work.
- [ ] Confirm the EAS project ownership and the App Store / Play accounts
      are accessible with the owner login (needed before the first store
      submission, not for preview builds).

No secret values appear in this checklist by design; the dashboard is
where the values live.
