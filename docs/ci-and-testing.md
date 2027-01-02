# CI and testing (P0.7)

How this repo checks itself: what runs where, what is a gate and what
is informational, and what is still blocked on devices/EAS. The
branch and review rules live in `AGENTS.md`; this document is the
operational detail for the checks themselves.

## The check list

Run everything locally before pushing (this is the list `AGENTS.md`
points at):

```bash
npm ci
npx expo install --check
npx expo-doctor
npm run typecheck     # tsc --noEmit (strict)
npm run lint          # eslint . --max-warnings 0: zero findings, whole repo
npm run format:check  # Prettier, whole maintained tree, see below
npm test              # every suite below, chained
npx expo export --platform android   # bundle smoke
```

`npm test` chains the individual suites. Each suite also runs on its
own:

| Suite            | Command                            | What it covers                                                                                                                   |
| ---------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Config scenarios | `npm run test:config`              | Env/build configuration validation (node, `scripts/`)                                                                            |
| API scenarios    | `npm run test:api`                 | Typed API client + query layer against a mock transport                                                                          |
| Gate scenarios   | `npm run test:gate`                | Version-gate policy against fake Remote Config sources                                                                           |
| Auth scenarios   | `npm run test:auth`                | Auth lifecycle, provider sign-in/linking, provisioning, account deletion, mocked Firebase                                        |
| Links scenarios  | `npm run test:links`               | Deep-link pipeline + association-file config                                                                                     |
| Jest render      | `npm run test:jest`                | jest-expo + React Native Testing Library render tests                                                                            |
| Monitoring       | `npm run test:monitoring`          | P0.6 scrubbing, classification, recovery, boundaries, telemetry                                                                  |
| Analytics        | `npm run test:analytics`           | P0.11 closed taxonomy, parameter scrubbing, disabled/no-op behavior, screen dedupe, enabled policy, native-transport degradation |
| Metro ownership  | `npm run test:metro`               | iOS launcher Metro ownership, process identity, checkout, config fingerprint, mode/account, stale and foreign listeners          |
| Simulator choice | `npm run test:simulator-selection` | Duplicate names, booted-first preference, explicit selection, and fallback behavior shared by doctor and launcher                |

The `scripts/test-*.mjs` suites are plain-node scenario suites. The
Metro ownership and simulator selection suites are shell fixture tests.
These checks are not Jest tests and are not being ported to Jest; the
two systems coexist (see "Jest conventions").

## iOS simulator launcher reuse

`npm run ios:simulator` and `npm run ios:simulator:test` admit an
existing Metro listener before dependency synchronization, service
startup, fixture seeding, simulator boot, or native build. Reuse
requires a healthy listener with a matching checkout, PID start
identity, verified Expo-parent process relationship at record time, a
launcher-owned SHA-256 config fingerprint, mode, and (for seeded test
mode) account alias. The private record lives under the
ignored `.expo/` directory. A foreign, stale, unrecorded, or mismatched
listener is left running and blocks launch with a next action. The
The iOS doctor reports the recorded mode only when the record matches
the live process and current ignored local config; it never reads the
process environment. Only a validated test-mode record can report
authenticated reuse readiness. The doctor and launcher use the same
booted-first simulator selector, with fallback only when no explicit
simulator name was requested. Matching warm launches keep Metro and
retain the existing native build signature path.

For Heritage UI verification, use the iPhone 17e as the primary compact
acceptance device. Check standard and maximum accessibility text sizes in
both Light and Dark appearance, including clipped text, wrapping, overlap,
truncated labels, horizontal overflow and control reachability. Reuse an
installed build only when `bp doctor mobile` confirms it is safe to reuse.

## CI job map (`.github/workflows/ci.yml`)

Runs on pull requests targeting `release/2.0` and on pushes to
`release/2.0`. All third-party actions are pinned to commit SHAs. No
production credentials, no EAS, no OTA, no deploys.

| Job         | Steps                                                                                                                    | Gate?                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| checks      | `lint` (zero findings, gating); `format:check`; `typecheck`; `expo install --check`; `expo-doctor`; Android export smoke | Yes                             |
| node-suites | Discovers every `test:*` script in `package.json` (except `test:jest`) and runs each one                                 | Yes                             |
| jest        | `npm run test:jest`                                                                                                      | Yes                             |
| audit       | Full `npm audit` report (informational); critical-severity gate over production dependencies                             | Gate only on the critical check |
| secrets     | gitleaks over the PR/push history                                                                                        | Yes                             |

The node-suites discovery is deliberate: when a branch that adds a
suite merges (P0.6's `test:monitoring` is the first example), CI runs
it with no workflow edit.

The Maestro smoke workflow (`.github/workflows/smoke.yml`) is
manual-only and is **not** part of CI gating; see "Maestro smoke".

## Lint policy

- `npm run lint` is `eslint . --max-warnings 0` — non-mutating, and
  it is the single gate: **zero errors and zero warnings across the
  whole repository.** `npm run lint:fix` is the explicit local fixing
  variant. CI never runs a mutating lint.
- There is no legacy exemption and no informational baseline. P0.7
  introduced a split gate (strict over P0-owned paths, informational
  full lint with a tracked 1-error/8-warning legacy baseline); P0.8
  fixed those findings and retired the split, along with the
  `lint:strict` script. If lint fails, the code changes — the gate
  does not. Narrow, justified inline suppressions are the only
  exception, and each needs a comment saying why.

## Format policy (Prettier)

- `.prettierrc.json` codifies the style the codebase already used
  (Prettier defaults: double quotes, semicolons, trailing commas,
  print width 80). Prettier was already a devDependency; P0.7 added
  the config and the gate.
- `npm run format:check` enforces that style over the **whole
  maintained tree**: `**/*.{ts,tsx,js,mjs,json,md,yml,yaml}` —
  source, tests, configuration, workflows, and documentation.
  `npm run format:write` applies it.
- `.prettierignore` now excludes only what should never be
  hand-formatted: dependencies, build output, generated native
  projects, the machine-managed `package-lock.json`, and binary
  assets. (P0.7 excluded the legacy areas to avoid one giant
  reformat; P0.8 paid that cost once, deliberately, in its own
  mechanical commit.)
- Note: Prettier's markdown formatter occasionally needs two
  `--write` passes to converge on long runbooks with list
  continuations. If `format:check` still flags a doc right after a
  `--write`, run `--write` once more; the converged result is
  stable.

The Android association JSON is a canonical deployment artifact shared
with the companion site. Its bytes are preserved and Prettier skips it.
The link scenario suite still checks its contents.

## Jest conventions

- Home: `__tests__/**/*.test.{ts,tsx}` (the `testMatch` in
  `jest.config.js` is scoped to exactly this, so Jest and the node
  suites can never pick up each other's files).
- Stack: `jest-expo` (SDK 58 preset), `@testing-library/react-native`
  v14, `react-test-renderer` pinned to the React version (19.3.0) —
  RNTL requires the renderer to match React exactly.
- Import test APIs from `@jest/globals` (`describe`, `it`, `expect`,
  `jest`) so the strict typecheck needs no `@types/jest`. With those
  imports, RNTL's automatic cleanup does **not** register: every
  test file must call `afterEach(cleanup)` itself, or rendered trees
  leak between tests and queries fail confusingly.
- Use `userEvent` for presses, not `fireEvent.press`: with this
  RN/RNTL combination, `fireEvent.press` on a `TouchableOpacity`
  leaves Pressability timers behind that corrupt subsequent renders
  in the same file. `userEvent.setup()` + `await user.press(...)`
  models the full press lifecycle and is stable.
- Mock at the seams the node suites already use (e.g.
  `versionGate/remoteConfig.ts`'s `RemoteConfigSource` shape) rather
  than mocking internals of the module under test.
- Screen tests that need auth state use
  `__tests__/helpers/mockAuthContext.ts` (import it first,
  mock-prefixed): a stand-in `auth/AuthContext` module whose value
  reads through getters into a mutable state object, so a test sets
  the session/profile/server state it wants without the real
  provider's Firebase and API wiring (P0.9).
- RNTL v14 is async: `render` and `renderHook` return promises and
  `rerender` returns a promise — `await` all three. (P0.8)
- `jest.mock` factories may only reference out-of-scope variables
  whose names start with `mock`, and factories execute while the
  module graph is still initializing. Share marker components from
  `__tests__/helpers/` and import them FIRST in the test file,
  mock-prefixed (`mockMarker`, `MockBoundary`), instead of calling
  `require()` inside factories (which also trips the
  `no-require-imports` lint rule). (P0.8)
- `babel.config.js` enables `babel-plugin-dynamic-import-node` only
  in the test env: Jest here runs without
  `--experimental-vm-modules`, so a real dynamic `import()` throws —
  and modules that load adapters via dynamic import (the version
  gate) would only ever exercise their fail-open path. The plugin
  rewrites `import()` to a deferred `require()` under Jest so
  `jest.mock` can substitute the adapter. Metro and production
  builds never see it.

## Maestro smoke

- Flows: `.maestro/launch-android.yaml` and
  `.maestro/launch-ios.yaml`. Each launches the installed dev client
  and waits for the "BEER PASSPORT" wordmark — present on the
  version-gate checking view and in the app header over the login
  screen — as the stable first signed-out surface. Two files because
  the Android package (`com.frank_pizz10.beerpassport`) and iOS
  bundle ID (`com.beerpassport`) differ; app identity is frozen, so
  do not try to unify them.
- Local run, with a dev client installed on a booted emulator or
  simulator: `maestro test .maestro/launch-android.yaml` (or the
  iOS file). Install Maestro from its pinned release (the workflow
  pins 2.13.0 and verifies the release checksum).
- GitHub run: Actions → "Smoke (Maestro, manual)" → Run workflow,
  pick a platform. The workflow prebuilds, assembles a debug dev
  client, boots an emulator/simulator, installs, and runs the flow.
- Prerequisites (all currently outstanding — this is why the smoke
  is manual, not a gate):
  - Repo secrets `GOOGLE_SERVICES_JSON` and
    `GOOGLE_SERVICE_INFO_PLIST` holding the Firebase config files
    (they are gitignored locally and provided by EAS in cloud
    builds; EAS is not restored yet).
  - A first successful manual run to shake out runner-specific
    issues (emulator profile, workspace/scheme discovery on iOS).
- **Device evidence blocker:** no device, simulator, or emulator
  evidence exists for this PR — this environment has no Xcode or
  Android SDK. The P0.7 acceptance line "actual device evidence
  recorded" stays open until the manual workflow (or a local dev
  client run) is executed and its result recorded here.

## Scanning gates

- **Dependencies:** CI prints the full `npm audit` report
  (informational) and gates on
  `npm audit --package-lock-only --omit=dev --audit-level=critical`:
  no critical vulnerabilities in the dependencies that ship in the
  app bundle. Dev-tooling findings and lower severities are tracked
  from the report, not gated, because the Expo/RN toolchain carries
  transitive moderate/high noise that would keep CI permanently red
  without a remediation plan; if a high-severity production finding
  appears, it gets its own fix PR. Note: the audit endpoint is not
  reachable from every development environment (some registry
  proxies block it), so the first CI run is the measured baseline —
  if it surfaces a pre-existing critical, fixing it (or recording
  Frank's exception) is the immediate follow-up.
- **Secrets:** gitleaks (pinned action) scans PR/push history with
  its default ruleset. This repo is a personal account, so no
  `GITLEAKS_LICENSE` secret is needed; if ownership ever moves to an
  organization, add that secret. A gitleaks hit follows the AGENTS.md
  protocol: flag Frank immediately, rotate first, history rewrite
  after — never just delete the file and move on.

## Independent review

Every PR follows the template in `.github/pull_request_template.md`:

1. Author fills the test report (what ran, where, exact results —
   including checks that could not run) and the hygiene
   attestations (no secrets/personal data, no generated outputs,
   identity untouched, scope tight).
2. A reviewer **other than the author** — a reviewer agent or a
   person — verifies the diff against the task scope and the test
   report before merge. The template's independent-review checkbox
   must be checked by that reviewer, not the author.
3. Frank merges. Agents stop at a green, reviewed PR.

## Known blockers and follow-ups

### Deferred: runnable Maestro smoke and device evidence

Status: **held for the EAS/build-configuration restoration follow-up**.
The automated PR CI gates are green; the manual smoke workflow is not yet
validated. P0.7's device-evidence acceptance item remains open. Merging
CI infrastructure does not close that item.

The workflow currently builds Debug dev clients without starting Metro or
embedding a JavaScript bundle. On a clean runner, Maestro cannot reach
the app surface it asserts. Firebase config secrets are also outstanding.
This affects manual smoke verification, not the automated PR gates.

Resume when EAS/build configuration is restored and the owner has approved
provisioning the Firebase config secrets. EAS itself is not technically
required for these local native builds; the hold groups this work with
restoration so the resulting workflow can be exercised on both platforms.

Follow-up scope (Codex coordinates; implementation via Muse):

1. Provide `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST` through
   repo secrets, following the existing owner approval process.
2. Make the smoke builds runnable on clean runners: either start Metro,
   wait for readiness, and connect each dev client to it, or build
   self-contained emulator/simulator apps with embedded JavaScript.
3. Run the manual Android and iOS workflows and verify that each reaches
   the actual signed-out app surface. Record the commit, run links,
   platform/device details, and results here; attach failure logs if any.
4. Close the device-evidence acceptance item only after both runs pass.
   Until then, describe the smoke workflow as unvalidated infrastructure.

No workflow execution, secret provisioning, or EAS changes are authorized
by this deferral note alone.

### Other follow-ups

- EAS is not restored: no EAS builds, no OTA, and no Sentry/EAS
  environment variables are configured by this work. (The Sentry
  project `frank-pizzella/beer-passport-mobile` exists; wiring its
  DSN into EAS belongs to P0.6 follow-up once EAS is back, and only
  on Frank's confirmation.)
- `.github/workflows/*` changes sometimes cannot be pushed by
  automation tokens that lack the `workflow` scope; if a push of a
  workflow change is rejected, Frank pushes the file from his own
  client — the file contents are the deliverable either way.
- Resolved in P0.8: the legacy lint baseline (1 error + 8 warnings)
  is fixed and the lint/format gates now cover the whole repository
  with no legacy exemptions (see "Lint policy" / "Format policy").
  The architecture restructure that accompanied it is documented in
  `docs/architecture.md`.

### A3: local authenticated iOS verification

Run `npm run ios:simulator:test` to prepare the seeded local environment, then
`npm run ios:verify`. The verifier checks doctor readiness, the selected booted
simulator, and the local database's active category 1 identity before running
the versioned Home and Category Maestro flows. It uses the existing test Metro
session and never seeds or restarts services. Set `IOS_SIMULATOR_NAME` to select
the same device as the launcher. Normal authentication is unchanged.

The Category row starts at Home and opens `beerpassport://categories/1`; it
expects `Local Demo Category`. A wrong identity fails the fixture check or the
destination assertion. The ignored `.expo/verification/a3.json` records each
row. `npm run ios:verify -- --resume` skips passed rows only when the revision,
content of tracked and untracked source files, device, appearance, fixture and
Metro mode and verified configuration fingerprint match. A failed Home blocks Category. A failed flow returns a bounded
message; inspect locally with Maestro before retrying. Checkpoints are local
evidence, not a substitute for CI or release verification.

The short BP-106E task record is: fixture category 1 (Local Demo Category),
route `beerpassport://categories/1`, authenticated Home → named Category;
Home and Category must both pass. Brewery, beer navigation, visual review and
release coverage belong to BP-106E/BP-107 and are not asserted by A3. Run
`npm run test:ios-doctor` and `npm run test:ios-verify` for the mocked doctor
and checkpoint regressions.

### Heritage focused checks

Run `npm run check:heritage` for shared action, touch target, and header changes.
Add the affected screen suites with Jest `--runInBand` during development.
The full `./bp check mobile` and applicable native acceptance remain required
before publication. See [the H3 audit](heritage-h3.md) for measurements and
verification boundaries.
