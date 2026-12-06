# Error monitoring and recovery (P0.6)

How the app reports operational failures, recovers from them, and how
updates are rolled back safely. Implemented in `monitoring/`, wired
into the API client, TanStack Query, the version gate, the auth
lifecycle, and the app root. This PR **publishes nothing and changes
no production configuration**: no OTA update was published and no
Remote Config value was touched. The Sentry project was created during
review as `frank-pizzella/beer-passport-mobile` on the Expo platform.
The DSN and build secrets still need to be configured in EAS before
events or source maps can be delivered from app builds.

## Architecture

```
screens / providers
      │  (never import a vendor SDK)
      ▼
monitoring/index.ts ── the `monitoring` singleton: reportError,
      │                reportApiError, reportEvent, addBreadcrumb
      ▼
monitoring/reporter.ts ── builds normalized events: allowlisted
      │                context only, scrubbed, deduped (10s window),
      │                buffered (max 20) until a transport attaches
      ├── monitoring/classify.ts ── report/ignore table for API errors
      ├── monitoring/scrub.ts ───── PII/secret scrubbing rules
      ▼
MonitoringTransport ── noop │ console (dev) │ Sentry
      │
monitoring/sentryTransport.ts ── the ONLY module importing
                                 @sentry/react-native; loaded
                                 dynamically, degrades to noop
```

Related pieces:

- `monitoring/ErrorBoundary.tsx` — app error boundary (below).
- `monitoring/gateTelemetry.ts` — version-gate outcome events.
- `monitoring/connectivity.tsx` — connectivity surface + offline
  banner (network recovery, below).
- `api/client.ts` `onError` hook + `api/queryClient.ts` final-failure
  hooks — the two central API reporting points. Screens do not report
  API errors individually.

## Sentry: fit and setup

**Fit.** Expo SDK 58 pins `@sentry/react-native` ~8.28 in its bundled
native modules; the dependency was added with
`npx expo install @sentry/react-native` (resolved to `~8.28.1`) and
`npx expo install --check` verifies alignment. The
`@sentry/react-native` config plugin is registered in `app.json`
without props, and `metro.config.js` uses `getSentryExpoConfig` (the
documented wrapper, which injects debug ids for source-map matching).
The native side (crash reporting) can only be validated in a real
build — see Blockers.

**Configuration posture**

- DSN comes only from `EXPO_PUBLIC_SENTRY_DSN` through
  `Constants/env.ts`. No DSN → no Sentry init; development builds get
  the console transport, preview/production get the no-op transport,
  and the app behaves exactly as before P0.6.
- `sendDefaultPii: false`; no user context is ever set (no id, email,
  or username).
- Error sample rate: SDK default 1.0 (error volume is small; every
  event is signal). `tracesSampleRate: 0` — no tracing. Session
  replay and profiling are not enabled — nothing that can capture
  payloads is on.
- Auto session tracking is on: it produces the crash-free session
  rate used as an OTA rollback signal, and carries no user data with
  PII sending off.

**Setup checklist (Frank; variable NAMES only — values live in the
Sentry UI and EAS secrets, never in this repo)**

**Hold:** EAS has not been set up again yet. Do not add the runtime DSN
or build secrets, or start an EAS build for Sentry, until the EAS project
and environment configuration have been restored.

- [x] Create the Sentry organization/project. Created in the Sentry UI
      as `frank-pizzella/beer-passport-mobile` on the Expo platform
      (React Native SDK); its DSN is available in project settings.
- [ ] Set `EXPO_PUBLIC_SENTRY_DSN` in each EAS environment
      (development / preview / production) that should report.
- [ ] For source-map/debug-symbol upload in EAS builds, set the
      build-time secrets `SENTRY_ORG`, `SENTRY_PROJECT`, and
      `SENTRY_AUTH_TOKEN` (an org auth token with project:releases
      scope) in EAS. These are build secrets, **never** `EXPO_PUBLIC_*`
      values and never committed.
- [ ] Rebuild the development client (`eas build --profile
development`): the Sentry native module only exists in binaries
      built after this change. JS-only delivery (OTA) cannot add it —
      see the runtime-version note under Rollback.
- [ ] Verify: launch the dev client, trigger the controlled crash
      (below), and confirm the event arrives in Sentry with no user
      data, no request body, and a scrubbed message.

## Scrubbing rules (enforced twice)

The reporter scrubs everything it builds; the Sentry transport then
installs the same functions (`monitoring/scrub.ts`) as the SDK's
`beforeSend` / `beforeBreadcrumb`, so SDK-collected data is held to
the same rules before transmission:

- The event `user` object is removed unconditionally.
- Request data: headers, cookies, query string, and body are dropped;
  only the method and a query-stripped URL survive.
- Keys named like credentials or identity (`authorization`, `token`,
  `password`, `secret`, `api-key`, `cookie`, `email`, `uid`,
  `user-id`, `body`, `payload`, `request`, `response`, `dsn`, …) are
  filtered at any depth.
- String values are pattern-scrubbed: email addresses, `Bearer …`
  values, JWTs, and sensitive `key=value` pairs are replaced with
  `[Filtered]`; URLs lose query and fragment.
- Reporter context is flat and allowlist-shaped by construction
  (kind, status, route template, platform, versions); route templates
  replace concrete ids (`/api/beers/:id`), so a path can never carry
  a user identifier into an event.
- Stack traces are kept in Sentry events (they contain code
  locations, not user data) and are **never shown to users** — the
  error boundary fallback displays no error text at all.

The test suite (`npm run test:monitoring`) plants secrets (email,
Bearer token, JWT, UID, password, body payload, URL query secret) in
events, breadcrumbs, and contexts and asserts none survive.

## Report / ignore classification

One table (`monitoring/classify.ts`) decides what becomes an error
event. Expected states never do:

| API error kind   | Decision               | Why                                                                         |
| ---------------- | ---------------------- | --------------------------------------------------------------------------- |
| `cancelled`      | ignore                 | caller/user intent                                                          |
| `validation`     | ignore                 | expected form/response validation outcome                                   |
| `notFound`       | ignore                 | domain answer; mapped to null by the domain layer                           |
| `authentication` | ignore                 | session expiry / missing token is a lifecycle state                         |
| `authorization`  | ignore                 | e.g. a private account is a domain outcome                                  |
| `application`    | ignore                 | the backend's business `{ Error }` result, shown to the user                |
| `rateLimit`      | ignore                 | flow control; Retry-After handling covers it                                |
| `network`        | report only when final | one attempt usually means the device is offline; after retries it is signal |
| `timeout`        | report only when final | same reasoning as network                                                   |
| `server`         | report                 | HTTP 5xx is an operational failure                                          |
| `unexpected`     | report                 | unclassified by definition                                                  |
| non-`ApiError`   | report                 | the client normalizes its failures; anything else is a bug                  |

"Final" means the failure survived the retry policy: TanStack Query
reports through its cache `onError` after retries are exhausted
(queries) or after the single mutation attempt; the API client's own
hook reports per attempt with `finalAttempt: false`. The reporter's
10-second fingerprint dedupe collapses the overlap into one event.

Also reported, through `reportError` with allowlisted context only:

- Error boundary catches (boundary name + top component name).
- Firebase Auth initialization failure (session `recoverableFailure`),
  once per entry into the state, with no message content.
- Account-deletion divergence states (`partialFailure`,
  `stagePersistenceFailed`, `backendAmbiguous`,
  `abortedSessionChanged`, `failed`): state name and boolean flags
  only. `requiresReauthentication` (normal) and `backendFailed`
  (retryable; its API error already flows through the client hook)
  are not reported.

Not reported: deep-link rejections. A malformed link is user input,
handled by the P0.5 pipeline with a user-facing notice; it is not an
operational fault.

## Error boundary

Two instances of `AppErrorBoundary` in `App.tsx`, on purpose:

- **Outer** (around the version gate): a crash in the gate's own UI
  or the connectivity banner yields the safe fallback instead of a
  dead app; retry remounts the gate, which re-runs its check.
- **Inner** (inside the gate, around auth + navigation): a screen
  crash is contained without touching the gate. While the gate is
  blocking, the app tree (and this boundary) is not mounted at all,
  so an app crash cannot take the blocking screen down; while the app
  is allowed in, a crash surfaces in the fallback, never hidden
  behind gate UI.

Fallback behavior (state machine in `monitoring/boundaryState.ts`):
plain-language message ("Something went wrong… your account and your
logged beers are safe"), one **Try again** action that re-renders the
children, and — if it crashes again after a retry — additional
guidance to fully restart the app. No stack traces, error messages,
or internal details are ever displayed. The caught error is reported
exactly once per failure, from `componentDidCatch`.

### Verifying on a device (controlled crash)

Verified headlessly: the state machine, the trigger's thrown error,
and the report-once contract (`npm run test:monitoring`). The React
component itself needs a dev client:

1. In a local `.env` (development only), set
   `EXPO_PUBLIC_CRASH_TEST=true`. Preview/production configuration
   with this flag set is refused at startup by `Constants/env.ts`.
2. Rebuild/restart the dev client so the flag is in the bundle.
3. A red "Trigger test crash (P0.6 dev only)" bar appears at the top
   of the app. Tap it: the fallback screen appears; with Sentry
   configured, a `ControlledTestCrash` event arrives scrubbed.
4. Tap **Try again**: the app re-renders normally (the trigger is
   disarmed after firing once per mount).
5. Remove the flag from `.env` when done.

## Network recovery

- Connectivity is read from expo-network — the same source that
  drives TanStack Query's `onlineManager` in `api/lifecycle.ts`.
  `ConnectivityProvider` (`monitoring/connectivity.tsx`) exposes it
  via `useConnectivity()` and shows a slim offline banner while the
  device reports no connection. Unknown state is treated as online;
  only an explicit "not connected" is offline.
- On reconnect, TanStack Query v5 does the data-layer work itself
  (verified against the installed query-core): the QueryClient
  resumes paused mutations and fires `onOnline()` on cached queries,
  which refetch when stale (`refetchOnReconnect`). The provider also
  calls `resumePausedMutations()` as a backstop; with nothing paused
  it is a no-op.
- **Resume is not retry.** A mutation started while offline is paused
  and completes its single attempt on reconnect. A mutation that
  already failed is never retried — mutation retry is 0 by policy
  (`api/queryClient.ts`), and no P0.6 code changes that. Non-idempotent
  operations get no automatic second attempt, ever.
- Connectivity changes never touch Firebase identity: they produce
  breadcrumbs only. The P0.4 session model has no connectivity-driven
  transition, and the test suite pins that an offline/online cycle
  leaves the session state bit-for-bit unchanged.
- Offline periods do not generate error events: `network` failures
  are only reported once final (see the classification table).

## Version-gate telemetry

`VersionGate` emits `version_gate_outcome` through the reporting
layer whenever the gate's outcome CHANGES (the emitter dedupes by
signature; foreground rechecks of the same outcome emit nothing).
Fields, all privacy-safe per `docs/version-gate.md` and hub §14.4:
`outcome` (`current` / `optional` / `required` / `fail-open`),
`policyOrigin` (`remote` / `defaults`), `policyMinimum`,
`policyLatest`, `gatePlatform`, `installedVersion`, and on fail-open
`failureClass` (`fetch-failed` / `fetch-timeout` / `policy-invalid` /
`source-unavailable`). The update URL is never attached. Nothing
about the gate's behavior, policy, timeouts, or fail-open semantics
changed — telemetry consumes the values the gate already computed.

## Maintenance and OTA rollback

### What OTA can and cannot reach here

`app.json` sets `runtimeVersion: { "policy": "fingerprint" }`: an
EAS Update applies only to binaries whose native fingerprint matches
the update's. Consequences, stated plainly:

- A JS-only change (screens, logic, copy) can ship over the air to
  every binary with the same fingerprint, per channel
  (development / preview / production in `eas.json`).
- Any native change — a new native module, a config-plugin change, an
  SDK upgrade — changes the fingerprint. It can ONLY ship in a new
  store/dev binary; existing binaries will never see it. **This P0.6
  change is such a change** (it adds the `@sentry/react-native`
  native module): it reaches users with the next binary, not by OTA.
- The version gate evaluates the installed BINARY version, never the
  OTA version, so an OTA rollback never changes gate outcomes.

### Staged rollout procedure (any production OTA)

1. Publish to the **preview** channel first; soak on internal devices
   (check the signals below) for at least a day for anything beyond a
   copy fix.
2. Publish to the **production** channel with a partial rollout where
   the EAS CLI supports it (`eas update --channel production
--rollout-percentage <n>`; confirm the flag on the installed CLI
   at execution time), starting small (10–25%).
3. Watch the signals for several hours before increasing the
   percentage; complete the rollout only when they are clean.
4. One channel move at a time; never bundle an OTA with a Remote
   Config policy change — if something breaks, you must know which
   change did it. (Gate policy rollout has its own procedure in
   `docs/version-gate.md`.)

### Monitoring signals

- **Crash-free sessions** (Sentry session tracking) for the new
  update's release vs. the previous one.
- **New fatal issues / error volume spike** in Sentry, especially
  issues whose fingerprint was not present before the update.
- **Gate telemetry**: a `fail-open` spike means a Remote Config or
  network problem, not an app crash — do not roll back the app for
  it; use the gate's own rollback (lower the policy values).
- **API error events** by kind: a `server` spike points at the
  backend; a client release does not fix it and should not be rolled
  back for it.
- Store reviews / direct user reports mentioning the update.

### Rollback criteria (any one is enough)

- Crash-free sessions for the update drop materially below the
  previous release (rule of thumb: below 99%, or a drop of more than
  1 percentage point) within the first hours of a rollout stage.
- A new fatal issue affects the core flows (launch, sign-in, logging
  a beer) at any meaningful volume.
- The update breaks a flow outright (reports + reproduction), even
  without crashes.

### Rollback steps

1. **Stop the rollout** if it is staged: do not raise the percentage.
2. **Republish the previous known-good update** to the channel:
   `eas update:republish` targeting the production channel (select
   the last good update group), or publish a fresh update from the
   last good commit if republish is unavailable. Clients pick it up
   on their next update check (app launch / foreground, per
   expo-updates defaults).
3. Verify on a device on that channel that the app reports the
   rolled-back update id and the failure is gone.
4. If the bad code is in the EMBEDDED bundle of a store binary, OTA
   cannot remove it from users who never fetch updates; the remedy
   is a fixed store build plus, if the flow is dangerous, a version
   gate minimum raise (Frank's call, `docs/version-gate.md`).
5. Record what shipped, what broke, and what was rolled back in the
   PR for the change.

### Authorization

Only **Frank** authorizes production changes: OTA publishes and
channel moves, rollout percentage changes, Remote Config edits,
Sentry project/settings changes, and store submissions. Agents
prepare and verify; they do not execute any of these. This document
is a procedure, not a standing authorization.

## Blockers / not verified here

- **Native builds**: no Xcode/Android SDK in the agent environment,
  so the Sentry native module, native crash capture, and the config
  plugin's native effects are unverified until Frank builds a dev
  client. JS-side behavior is covered by `expo export` (android +
  ios succeed) and the headless suites.
- **Sentry project**: exists (`frank-pizzella/beer-passport-mobile`,
  created 2026-12-04). End-to-end event delivery from a device is
  still unverified, and the Sentry EAS environment variables remain
  unwired until EAS is restored (see README § Known blockers).
- **Error boundary component rendering**: the class component needs a
  React renderer/device; its logic (state machine, trigger, report
  contract) is headlessly tested, and the device steps are above.
- **Source-map upload**: depends on the EAS build secrets being set;
  without them, events still arrive, with minified stacks.
