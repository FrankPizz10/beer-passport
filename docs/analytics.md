# Firebase Analytics (P0.11)

How the app measures product behavior with Firebase Analytics, what
it may and may not log, and how to validate it. Implemented in
`analytics/`, wired into the auth screens, the beer mutations, the
share action, the friend request, the search screen, the version
gate, and the single navigation listener in `app/AppProviders.tsx`.

This PR **publishes nothing, changes no Firebase console value, and
changes no billing**: it uses the existing `beerpassport-b31d8`
Firebase project and its no-cost Google Analytics for Firebase
(GA4) offering. No paid GA4 feature is used (no GA4 360, no
BigQuery export, no audiences beyond the defaults, no
data-retention changes). Live DebugView / production verification
is still owner/device work after a rebuilt binary — see
"Validation" below. It is **not** claimed as verified here, exactly
like the P0.6/P0.9 device-verification notes.

## Architecture

```
screens / providers / hooks / gate
      │  (never import a vendor SDK; log only on success paths)
      ▼
analytics/index.ts ── the `analytics` singleton + initAnalytics()
      │                (enabled policy; lazy config read; dynamic
      │                 native transport; never throws)
      ▼
analytics/client.ts ── AnalyticsClient: scrub → dedupe → transport
      │                (starts disabled; log/logScreen/setEnabled)
      ├── analytics/events.ts ── closed taxonomy + scrubEvent
      ├── analytics/policy.ts ── enabled policy (pure)
      ├── analytics/navigation.ts ── deepest-route resolver (pure)
      └── analytics/transports.ts ── noop │ console (dev)
      ▼
AnalyticsTransport ── noop │ console │ Firebase (native)
      │
analytics/analyticsTransport.ts ── the ONLY module importing
      │                          @react-native-firebase/analytics;
      │                          loaded dynamically, degrades to null
      ▼
@react-native-firebase/analytics (native Firebase SDKs)
```

Related pieces:

- `analytics/events.ts` — the closed event taxonomy and the
  scrubber. The only place event names and parameter shapes live.
- `analytics/client.ts` — the client every call site uses.
- `analytics/policy.ts` — when collection may run (pure, tested).
- `analytics/navigation.ts` — the navigation-state resolver (pure,
  tested).
- `analytics/transports.ts` — no-op and console transports.
- `analytics/analyticsTransport.ts` — the native adapter.
- `analytics/index.ts` — the singleton, `initAnalytics()`, and the
  `analytics` object app code imports.
- `scripts/test-analytics.mjs` — the node suite
  (`npm run test:analytics`).

## SDK choice (verified from the official docs)

**`@react-native-firebase/analytics` 27.2.0**, matching the
installed `@react-native-firebase/app` 27.2.0. Installed with
`npx expo install @react-native-firebase/analytics`, so the version
is aligned by Expo's own tooling (`npx expo install --check`
verifies it). Sources: the React Native Firebase Analytics usage
docs (`https://rnfirebase.io/analytics/usage`, read December 5, 2026) and the installed 27.2.0 type declarations.

Why not the Firebase JS SDK's analytics module:

- The JS SDK module needs IndexedDB (`isSupported()` checks for
  IndexedDB support and returns false where it is absent), and
  React Native has no IndexedDB. This is the same limitation that
  forced React Native Firebase for Remote Config in P0.3a.
- The app already proves it: `auth/firebase.tsx` exports an
  `analytics` promise built from the JS SDK's `getAnalytics` /
  `isSupported`, and it resolves to null on device. That export is
  pre-existing, unused anywhere else, and left untouched — P0.11
  does not use it.
- The native module talks to the SAME `beerpassport-b31d8` project;
  the JS SDK keeps owning Auth, so the existing Firebase Auth
  identity and UID mapping are preserved.

What the choice needs, and what it does not:

- **No additional config plugin beyond the app plugin's setup,
  except the analytics plugin itself** (see "Native build
  requirements"): the analytics plugin is registered in `app.json`
  for its Podfile flag and its Expo SDK 58 link-attribution
  handling. No new Firebase console value, EAS secret, or config
  file was added.
- **New Architecture is required from v26** for packages with a
  native bridge (per the same docs). The app already satisfies
  this: Expo SDK 58 / React Native 0.88 default to the New
  Architecture, and `@react-native-firebase/remote-config` 27.2.0
  — a TurboModule since v26 — already ships in this app (P0.3a).
- **The existing native config files already carry the Analytics
  config.** `app.json` points Android at `./google-services.json`
  and iOS at `./GoogleService-Info.plist` (the same files the
  `@react-native-firebase/app` plugin has consumed since P0.3a);
  both are gitignored local files / EAS file environment variables
  and were NOT changed. The Android file's `measurementId` and the
  iOS plist's analytics settings are what the native SDKs read —
  no new value was supplied. The optional web `measurementId`
  (`EXPO_PUBLIC_MEASUREMENT_ID`) is for the JS SDK only and is not
  used by the native module.

## Native build requirements

This change adds a native module, so **it requires a NEW
development-client / store binary and cannot ship via OTA**
(fingerprint runtime version: any native change produces a new
runtime version, and updates only land on matching binaries).
Existing binaries keep behaving exactly as before P0.11: the
analytics client stays disabled when the native module is absent,
and no call site can crash or block on it.

What changed for the build:

- `package.json`: `@react-native-firebase/analytics` 27.2.0.
- `app.json` plugins: `@react-native-firebase/analytics` with
  `{ "ios": { "withoutAdIdSupport": true } }`. The option is the
  plugin's documented flag: during prebuild it writes
  `$RNFirebaseAnalyticsWithoutAdIdSupport = true` into the
  generated iOS Podfile, which links `FirebaseAnalyticsCore`
  instead of `FirebaseAnalytics` — the IDFA symbols are not
  linked at all, so there is nothing to collect and no App
  Tracking Transparency handling is needed for Analytics. (The
  plugin also adds the SDK 58 link-attribution calls to
  `AppDelegate.swift` during prebuild; do not add them by hand or
  a link will be recorded twice.)
- `firebase.json` `react-native` keys (all build-time, all
  reversible by rebuilding with different values; none is a
  Firebase console change):
  - `google_analytics_automatic_screen_reporting_enabled: false` —
    the native SDKs would otherwise also emit a `screen_view` for
    the single native Activity/ViewController on every JS
    navigation. Only the manual `logScreenView` events in the
    inventory below are wanted.
  - `google_analytics_adid_collection_enabled: false` (Android) —
    no Advertising ID collection.
  - `analytics_idfv_collection_enabled: false` (iOS) — no
    Identifier for Vendor collection.
  - `google_analytics_ssaid_collection_enabled: false` (Android) —
    no Android ID collection.
  - `google_analytics_registration_with_ad_network_enabled: false`
    (iOS) — no SKAdNetwork registration for ad attribution.
  - Deliberately NOT set: `analytics_auto_collection_enabled`.
    Collection on/off is decided at runtime by the enabled policy
    (`setAnalyticsCollectionEnabled`), which must stay
    authoritative; a build-time default would only muddy it.

Rebuild checklist (Frank; same shape as the P0.6/P0.9 lists):

- [ ] Rebuild the development client (`eas build --profile
development` or `npx expo run:ios` / `npx expo run:android`):
      the Analytics native module only exists in binaries built
      after this change.
- [ ] Verify in DebugView (steps under "Validation" below).
- [ ] No EAS environment variable needs to be set for Analytics
      itself. `EXPO_PUBLIC_ANALYTICS_ENABLED` is optional and
      defaults to the build-follows policy; set it only to force
      collection on/off (see "Enabled policy").

## Enabled policy

Collection runs only when the policy in `analytics/policy.ts`
says so, in this priority order:

1. **Explicit kill-switch wins over everything.**
   `EXPO_PUBLIC_ANALYTICS_ENABLED=false` disables collection in
   every build. `EXPO_PUBLIC_ANALYTICS_ENABLED=true` enables it
   even in a development build — this is the DebugView override
   (see "Validation").
2. **Otherwise collection follows the build:** ON in
   preview/production, OFF in development. Development means
   EITHER the `__DEV__` bundle flag OR the `development` EAS
   environment, so a release build of the development profile is
   still off.
3. **Whenever collection is on but the native module cannot load**
   in this binary, the transport degrades to console
   (development) or no-op (preview/production). Events are never
   lost to a crash, and nothing is sent anywhere the native SDK
   cannot run.

`initAnalytics()` (called once from `index.ts` next to
`initMonitoring()`) resolves the policy, attaches the transport,
and calls `setAnalyticsCollectionEnabled` on the native SDK. It
never throws and never blocks startup; analytics calls made
before it finishes are no-ops (the client starts disabled).

The config read is deliberately lazy: `analytics/index.ts` reads
`Constants/env.ts` inside `initAnalytics()`, not at module load,
because the file is imported by screens all over the app and
`Constants/env.ts` throws at load when the environment is
invalid. Importing the `analytics` singleton can therefore never
throw at load time or break a Jest render test. A config read
failure degrades to the default policy instead of breaking the
app.

**Analytics never blocks or delays anything.** Every call is
fire-and-forget behind the never-throw client: no `await`, no
callback into auth, navigation, or the API layer. If the
transport throws, the client swallows it and returns false. Auth,
navigation, and core behavior work identically with analytics
disabled, with the native module absent, and with the transport
broken.

## Consent — the unresolved decision, stated plainly

**There is currently no in-app consent prompt, and this PR does
not build one.** That is an owner decision, not an oversight, and
it is recorded here rather than silently assumed:

- Collection is limited to anonymous, non-identifying events (the
  inventory below): no Firebase UID, no email, no name, no
  location, no free text, no user properties, no `setUserId`, no
  advertising/vendor/device identifiers (see "What is never
  collected"). The native SDK's own automatic events
  (`first_open`, `session_start`, `app_update`, and similar) still
  apply; they carry the app-instance ID the SDK generates, which
  is not a user identifier.
- The kill-switch (`EXPO_PUBLIC_ANALYTICS_ENABLED=false`) and the
  runtime seam (`analytics.setEnabled(false)`) are the hooks a
  consent prompt would use: the prompt would call `setEnabled`
  with the user's choice, and the policy's explicit-flag branch
  already exists for the build-time side of it.
- **Before store submission, Frank decides:** whether a consent
  prompt and/or a privacy-policy update is required for the
  markets the app ships in. If the answer is yes, the prompt is
  built then, on top of the seams above — not retrofitted into
  this PR, and not a reason to hold the rest of the
  implementation.

## Event inventory

The closed taxonomy in `analytics/events.ts`. A call site passes
a name and a params object; `scrubEvent` decides what (if
anything) may leave the device. Unknown events, unknown
parameters, and disallowed values are dropped — the parameter
schemas below are the whole truth, and there is no free-text
parameter anywhere in the taxonomy.

| Event                    | Parameters                                          | Logged when (call site)                                                                                                                                                                                                      | Never carries                                |
| ------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `screen_view`            | `screen_name` (closed route allowlist)              | One navigation listener (`app/AppProviders.tsx` `onReady` / `onStateChange`), deepest focused route; consecutive identical screens log once                                                                                  | Route params, ids, any screen content        |
| `login`                  | `method`: `password` \| `google` \| `apple`         | Successful sign-in only (`features/auth/LoginScreen.tsx`, `features/auth/CreateNewAccount.tsx` provider path when the profile already exists)                                                                                | Email, UID, name, tokens                     |
| `sign_up`                | `method`: `password` \| `google` \| `apple`         | Successful account creation (`CreateNewAccount` email path) or a provider sign-in whose profile is `missing` (a first sign-up)                                                                                               | Email, UID, name, tokens                     |
| `profile_completed`      | none                                                | Successful profile provisioning (`CreateNewAccount` inline provisioning; `features/auth/CompleteProfile.tsx`)                                                                                                                | Username, age, email, UID                    |
| `beer_logged`            | `source`: `beer_screen` \| `search` \| `collection` | Server-confirmed success of the tried/liked mutation (`features/beers/hooks.ts`); catalog and Discover use `search`, collection rows use `collection`                                                                        | Beer id/name, UID, the row                   |
| `beer_unlogged`          | `source` as above                                   | Server-confirmed success of the un-try mutation (`features/beers/hooks.ts`); catalog and Discover use `search`, collection rows use `collection`                                                                             | Beer id/name, UID                            |
| `collection_created`     | none                                                | **Defined but unwired**: no collection-creation UI exists in the app today (no POST to `/api/collections` anywhere), so there is no call site. Wire it at the creation call site when creation lands; do not invent one here | Collection name/id                           |
| `friend_request_sent`    | none                                                | After `addFriend` resolves (`features/social/OtherUserScreen.tsx`)                                                                                                                                                           | Friend id/name, UID                          |
| `search_performed`       | none                                                | Once per search session, when the query transitions from empty to non-empty (`features/search/SearchScreen.tsx`); clearing the query re-arms it                                                                              | Query text, result counts, result contents   |
| `share_opened`           | `target`: `beer` \| `collection`                    | After the share sheet opens from a beer (`features/catalog/BeerScreen.tsx`); only `beer` is a live target today                                                                                                              | Beer id/name, the shared URL/message         |
| `version_gate_blocked`   | none                                                | Once per required policy, when the gate evaluates `required` (`versionGate/VersionGate.tsx`)                                                                                                                                 | Installed version, policy values, update URL |
| `version_gate_dismissed` | none                                                | When the user dismisses the optional-update banner (`versionGate/VersionGate.tsx`)                                                                                                                                           | Installed version, policy values, update URL |

Notes on the inventory:

- **Success only, everywhere.** Failures, cancellations, and
  linking-required/unavailable outcomes log nothing. An
  optimistic beer-log update logs nothing; only the server's
  confirmation does. Account deletion logs nothing at all (it is
  a sensitive lifecycle event, and its operational states already
  flow through monitoring).
- **Provider sign-in `login` vs `sign_up`.** The flow's outcome
  carries no `isNewUser`; it carries `profileStatus`. A
  profile-less identity (`missing`) is a first sign-up; an
  existing profile is a return sign-in. A returning user whose
  profile is genuinely missing (interrupted sign-up) is therefore
  counted as a sign-up on re-sign-in — accepted and documented,
  because the profile genuinely does not exist yet at that point.
- **`screen_view` placement.** The P0.11 task text says the
  listener lives "in RootNavigator". It does not, and the reason
  is mechanical, not a preference: the `NavigationContainer` — the
  only object that emits navigation state changes and exposes the
  current route — is created and owned by `app/AppProviders.tsx`,
  whose provider order is pinned by
  `__tests__/app/AppProviders.test.tsx`. A listener created inside
  `RootNavigator` cannot obtain a connected container ref without
  restructuring that pinned composition (a standalone
  `useNavigationContainerRef()` is never attached to the container
  and stays unready forever). The single listener therefore
  attaches to the container in `AppProviders` (its `onReady` /
  `onStateChange` props — the pattern the React Navigation and
  React Native Firebase screen-tracking docs both prescribe), the
  deepest route is resolved by the pure
  `analytics/navigation.ts` helper, and the closed allowlist is
  derived from `RootNavigator`'s route table. There is still
  exactly ONE listener, and the dedupe / allowlist guarantees are
  unchanged — only the attachment point moved to where the
  container lives.
- **The stack container is not a screen.** `getCurrentRoute()`
  returns the deepest focused route, so the `BottomTabNavigator`
  stack screen itself never surfaces as a `screen_view`; the
  allowlist deliberately excludes it and the four tab container route names.
  The leaf routes (`Home`, `SearchBeers`, `Notifications`, `YourBeers` and
  the shared details) remain in the allowlist, preserving existing event names.

## What is never collected

Explicitly excluded — documented here so a future addition has to
argue against the list, not slip past it:

- User IDs (Firebase UID), emails, names/usernames, ages.
- Beer, brewery, or collection names, ids, or any free text.
- Search query text, result contents, or result counts.
- Tokens, passwords, secrets, raw errors, request/response
  payloads, URLs.
- Location.
- `setUserId` (never called anywhere), user properties (never
  set anywhere).
- Advertising ID (Android AdId collection off in `firebase.json`;
  iOS IDFA symbols not linked at all via the plugin's
  `withoutAdIdSupport`; SKAdNetwork registration off), IDFV, SSAID.
- Crashlytics, Performance Monitoring, Remote Config changes,
  paid GA4 features (no GA4 360, no BigQuery export, no audiences
  beyond defaults, no data-retention changes).

Enforcement is in code, not just in this document: the parameter
schemas admit only closed enums, booleans, and finite numbers, so
there is no parameter shape that could carry any of the above;
`scrubEvent` additionally rejects string values shaped like an
email address, a JWT, or a `Bearer …` token as defense in depth.
The node suite plants all of the above in params objects and
asserts none survive (`npm run test:analytics`). The JWT-shaped and
generic-key-shaped fixtures are assembled at runtime to avoid committing
secret-like literals. Their original findings were synthetic test values;
their exact historical fingerprints are recorded in `.gitleaksignore` so
the commit-history scan can stay enabled without suppressing other findings.

## Environment handling

| Build                                                        | Collection                                        |
| ------------------------------------------------------------ | ------------------------------------------------- |
| Development (`__DEV__` or `development` EAS env), flag unset | OFF                                               |
| Preview / production, flag unset                             | ON (once the binary contains the native module)   |
| Any build, `EXPO_PUBLIC_ANALYTICS_ENABLED=false`             | OFF                                               |
| Any build, `EXPO_PUBLIC_ANALYTICS_ENABLED=true`              | ON (DebugView override)                           |
| Any build, native module absent / load failure               | OFF (degraded to console in dev, no-op otherwise) |

The flag is optional, documented in `.env.example`, and read
only by `analytics/index.ts` through `Constants/env.ts`. No EAS
secret is involved (the flag is a plain on/off value), and no
preview/production environment needs a new variable for
Analytics itself.

## Validation

Headless (runs in this repo, green — see the implementation
report for the counts):

- `npm run test:analytics` — 46 checks: allowlist enforcement,
  parameter scrubbing (including a fuzz-style PII case over every
  event), disabled/no-op behavior, throwing-transport safety,
  representative flows, screen dedupe, transports, the enabled
  policy, navigation-state resolution, and native-transport
  degradation in Node (resolves null, never throws).
- Negative control (run during implementation): the same suite
  against a naive pass-through scrubber fails 16 checks, proving
  the suite guards the scrubbing rather than passing vacuously.
- `__tests__/analytics/analyticsWiring.test.tsx` (Jest) — the
  login screen logs exactly one `login` event with the method only
  on success, nothing on failure, `login` vs `sign_up` by profile
  status on Google sign-in, and nothing on cancellation.
- `npx tsc --noEmit`, `npm run lint` (zero), `npm run
format:check`, `npx expo-doctor`, `npx expo export` (android +
  ios), `npx expo config` (identifiers unchanged) — all run as
  part of the P0.11 validation; see the implementation report.

Device / console (owner work, NOT verified here):

1. Rebuild the dev client (the native module only exists in
   binaries built after this change).
2. For DebugView: set `EXPO_PUBLIC_ANALYTICS_ENABLED=true` in a
   local `.env` (development only) and restart the dev client, so
   collection is on in the dev build.
3. iOS: enable debug mode by adding the `-FIRDebugEnabled`
   launch argument in Xcode (it stays on until launched with
   `-FIRDebugDisabled`). Android: run `adb shell setprop
debug.firebase.analytics.app com.frank_pizz10.beerpassport`
   (it stays on until `adb shell setprop
debug.firebase.analytics.app .none.`). Analytics batches
   uploads roughly hourly; debug mode is what makes events appear
   promptly.
4. In the Firebase console, open the `beerpassport-b31d8`
   project's Analytics DebugView and confirm the events arrive:
   sign in (email and a provider), sign up, complete a profile,
   log and un-log a beer, send a friend request, run a search,
   share a beer, and navigate between screens (one `screen_view`
   per screen, no duplicates on re-render, nothing for unknown
   routes). Confirm no event carries an identifier, an email, a
   name, or query text.
5. Confirm the Analytics property linkage: the events land in
   the `beerpassport-b31d8` project's Analytics (not another
   project), with no billing change and no paid feature enabled.
   If DebugView shows nothing, check first that the binary is the
   rebuilt one (an OTA update cannot deliver the native module)
   and that the kill-switch is not set to `false`.

## Cost

GA4's no-cost tier. Volume is bounded by the allowlist (12
events, no high-frequency event: the busiest are `screen_view`
at most once per navigation and `search_performed` at most once
per search session) and by the enabled policy (off in
development by default). No paid Firebase product was enabled
and no billing change was made.

The shared Edit Profile route uses the allowlisted `EditProfile` screen name. It carries no profile data.
