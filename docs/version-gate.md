# Version gate and app–server compatibility (P0.3a)

Implements hub `operations/BeerPassport_P0_Implementation.md` §14.4.
Code lives in `versionGate/`:

| File                            | Role                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `versionGate/policy.ts`         | Pure policy core: semantic version comparison, Remote Config policy validation, gate evaluation, render decision. No React Native or Firebase imports. |
| `versionGate/fetchPolicy.ts`    | Fetch + validate orchestration over an injected Remote Config source. Never throws; every failure resolves to the bundled defaults.                    |
| `versionGate/remoteConfig.ts`   | Adapter over `@react-native-firebase/remote-config`; reads the installed version from `expo-application`. Loaded dynamically by the provider.          |
| `versionGate/VersionGate.tsx`   | App-entry provider (mounted in `App.tsx` between `QueryProvider` and the rest of the tree). Owns evaluation, foreground recheck, and dismissal state.  |
| `versionGate/UpdateScreens.tsx` | Blocking required-update screen, dismissible update banner, and the neutral checking view.                                                             |

Tests: `npm run test:gate` (headless scenarios over the pure core and
the API client). `npm run test:api` and `npm run test:config` cover the
preserved legacy contracts.

## Why the native Remote Config package

The Firebase JS SDK's `firebase/remote-config` module cannot run in
React Native: its storage layer opens IndexedDB
(`indexedDB.open(DB_NAME, DB_VERSION)` in `@firebase/remote-config`),
and React Native has no IndexedDB. §14.4 anticipates this ("verify
React Native support; use compatible native integration if needed"),
so the gate uses `@react-native-firebase/remote-config` (with
`@react-native-firebase/app`) against the **same** Firebase project.
Firebase Auth stays on the JS SDK in `auth/firebase.tsx`, untouched:
the existing auth identity and Firebase UID mapping are preserved.

Three version domains stay independent, per §14.4:

- **Installed binary version** — `expo-application`'s
  `nativeApplicationVersion`. This is the only version the gate
  evaluates. OTA (EAS Update) manifest/runtime versions are never
  consulted, so an OTA update can never block or unblock a user.
- **API contract version** — not yet agreed with the backend; see
  "API version metadata" below.
- **EAS native runtime fingerprint** — build/update compatibility
  (P0.2), unrelated to this gate.

## Policy shape

Six Remote Config parameters, per platform by suffix, so iOS and
Android roll out independently:

| Parameter                                         | Meaning                                                                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `minimum_version_ios` / `minimum_version_android` | Below this installed version, the app blocks on the required-update screen.                                                           |
| `latest_version_ios` / `latest_version_android`   | Below this (and at or above minimum), the app shows the dismissible update nudge.                                                     |
| `update_url_ios` / `update_url_android`           | Store listing the update actions open. Must be `https` on `apps.apple.com` / `itunes.apple.com` (iOS) or `play.google.com` (Android). |

Bundled defaults (also registered as Remote Config in-app defaults)
are `minimum = 0.0.0`, `latest = 0.0.0`, `update_url = ""` for both
platforms: with no remote values in force, every install is "current"
and the app behaves exactly as V1 did.

### Validation and fail-open

A fetched policy is trusted only as a whole. It is discarded for the
bundled defaults when any of these holds:

- a version is not a dotted-numeric version (e.g. `2.1.0`);
- `minimum_version` is greater than `latest_version`;
- `update_url` is missing while the policy could block or nudge
  anyone, is not a URL, is not `https`, or is not on the platform's
  allowlisted store hosts.

Fetch failure, fetch timeout (hard bound: 5 seconds), offline, a
missing native module, and unreadable values all resolve to the
defaults as well. **The gate fails open, always.** It is a UI entry
gate, not a security control: it never weakens or replaces API
authentication or authorization, which remain enforced server-side
on every request regardless of the gate's state.

Version comparison is numeric per segment (`2.10.0 > 2.9.0`); missing
trailing segments count as 0 (`2.1` equals `2.1.0`).

### Gate behavior

- **Below minimum:** the blocking screen replaces the app UI. The
  navigation tree is not mounted, so deep links (and the auth-gated
  `DeepLinkProvider`) cannot render app content past the gate; the
  link is handled by the existing providers once the app is allowed
  in. The screen offers "Update now" (opens `update_url`) and
  "I updated, check again".
- **Between minimum and latest:** the app runs normally with a
  dismissible banner. Dismissal is remembered per `latest_version`
  value for the session: a later bump of `latest_version` shows the
  banner again; dismissal never applies to the blocking state.
- **At or above latest:** no gate UI.
- **Recheck:** evaluation re-runs on every return to the foreground
  (`AppState`) and on demand from the blocking screen, re-reading the
  installed version each time, so a user who updates in the store is
  let in without a cold restart. Remote Config refetches are
  throttled by a 1-hour minimum fetch interval; rechecks inside the
  window re-evaluate the last activated values, which is sufficient
  because the value that changed is the installed version.
- **Accessibility:** headings use the header role, body copy is plain
  text, and every action is a labelled button with at least a 48pt
  touch target.

## API version metadata and incompatibility handling (status: inert)

§14.4 asks the client to send **agreed** app version / build /
platform / API-contract metadata and to handle **documented**
incompatibility responses. As of this work, neither exists: verified
against the server code in P0.3, the backend reads no version header,
and hub TD-6 (the version policy these would implement) is a proposal,
not a deployed contract (§14.2). Per §14.4's own rule — "do not
invent deployed contracts" — this PR therefore changes nothing on the
wire:

- `api/metadata.ts`'s `metadataHeaders()` still returns no headers
  (pinned by a `test:gate` scenario).
- No incompatibility `ApiError` kind exists; an undocumented response
  such as HTTP 426 currently maps to the ordinary non-retryable
  `unexpected` kind (also pinned by `test:gate`).

**Activation point, once the backend agreement lands** (header names
and the incompatibility signal shape agreed and implemented
server-side first):

1. Return the agreed headers from `metadataHeaders()` in
   `api/metadata.ts` — the client already merges the provider's
   headers into every request; this is the only change needed.
2. Map the agreed signal in `errorForStatus` in `api/client.ts` to a
   dedicated `ApiError` kind in `api/errors.ts`. A new kind is
   automatically non-retryable (`isRetryableApiError` only retries
   the kinds it lists), satisfying §14.4's "no retry loops" rule.
3. Have `VersionGate` treat that kind as a required-update state so
   the user lands on the same blocking screen.

## Rollout and rollback guidance

**No live policy was changed by this work.** Everything below is for
the owner, in the Firebase console, after a build containing the gate
is live in the stores.

### Console setup checklist (one time, owner)

- [ ] Firebase console → Remote Config: create the six parameters
      from the table above. Start with the bundled-default values
      (`0.0.0` / `0.0.0` / empty) so publishing them changes nothing.
- [ ] Download `google-services.json` (Android app) and
      `GoogleService-Info.plist` (iOS app) from Project settings.
      For local builds, place them in the repo root (they are
      gitignored, like `.env`). For EAS builds, provide them as
      file-type environment variables in each EAS environment so
      prebuild can find them at the paths set in `app.json`.
- [ ] Rebuild the development client (`eas build --profile
development` or `npx expo run:*`): the native Remote Config
      module only exists in builds made after this PR. Older binaries
      have no gate at all — V1 can never be retroactively gated
      (§14.4); it is retired by policy decision, not by this code.
- [ ] Verify on a device with the default-valued template: the app
      must open normally with no gate UI.

### Raising the policy (staged rollout)

1. Ship the new store build and confirm it is available to all users
   on the platform (store review complete, rollout at 100%).
2. Set `latest_version_<platform>` to the new version. Users on the
   previous version see the dismissible nudge; nobody is blocked.
   Watch adoption and error telemetry for at least a few days.
3. Only when a change genuinely requires it (a breaking contract the
   backend can no longer serve additively), raise
   `minimum_version_<platform>` — never above a version every
   affected user can actually install. Backend-first ordering from
   §14.4 applies: deploy the compatible backend, then the frontend,
   then move the policy.
4. Move one platform at a time; iOS and Android policies are
   independent for exactly this reason.

### Rollback

- **Lower `minimum_version_<platform>`** (to the previous value, or
  to `0.0.0` to open the gate completely) and publish. That is the
  whole rollback: no app release, no OTA. Clients pick it up on
  their next fetch (within the 1-hour fetch interval, sooner on
  cold start).
- If `latest_version` was raised by mistake, lower it the same way.

### Emergency procedure (bad policy pushed)

1. In the Firebase console, set both `minimum_version_*` values to
   `0.0.0` and publish immediately. This opens the gate for everyone
   on their next fetch.
2. Users already looking at the blocking screen can tap
   "I updated, check again" after the corrected policy fetches; a
   cold restart also re-fetches.
3. Even a total Remote Config outage cannot lock users out: fetch
   failure falls back to the bundled defaults, which never block.
4. Fix the bad values, re-validate against the rules in
   "Validation and fail-open" above, and republish.

### Telemetry (privacy-safe)

When gate telemetry is wired (P0.6 error monitoring is the natural
home), measure only: gate evaluation counts by outcome
(current / optional / required), platform, installed version, and
policy origin (remote vs defaults). Never attach user identity,
Firebase UID, tokens, or any per-user identifier to gate events —
adoption is a population question, and §14.4 requires telemetry
without PII. Until then, adoption can be read from store console
version distribution.
