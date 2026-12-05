# App architecture (P0.8)

How the BeerPassport app is organized: who owns what, which way
dependencies may flow, where state lives, and where new code goes.
This document describes the structure as of the P0.8 restructure;
when you move something, update it in the same PR.

## Shape at a glance

```text
index.ts                 monitoring init, then registerRootComponent
App.tsx                  joins providers and navigator, nothing else
app/                     application composition (this package's work)
  AppProviders.tsx       the provider tree (order documented in-file)
  RootNavigator.tsx      the stack route table + shared headers
  navigationTypes.ts     RootStackParamList + screen prop types
features/<domain>/       screens, feature hooks, feature components
api/                     typed API client, query client, schemas
auth/                    Firebase identity: init, session, profile,
                         provider, provider sign-in + linking and
                         profile provisioning (P0.9), account deletion
versionGate/             Remote Config version policy (P0.3a)
deepLinks/               the one inbound-link pipeline (P0.5)
monitoring/              error reporting, boundaries, connectivity
theme/                   styling boundary (skeleton; P0.10 owns it)
components/              shared UI used by more than one feature
shared/                  cross-feature pure helpers (no domain owner)
Constants/               env.ts — the only place config is read
types/                   shared types (models.ts: legacy payloads)
__tests__/               Jest/RNTL render + hook tests
scripts/                 plain-node scenario suites (test-*.mjs)
docs/                    runbooks (api, auth, gate, links, monitoring,
                         environments, CI) + this file
```

## Folder ownership and dependency direction

| Folder               | Owns                                                                                                                                                                          | May depend on                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `app/`               | Composition: providers, navigator, navigation types                                                                                                                           | Everything below (it is the composition root)                                                                                  |
| `features/<domain>/` | That domain's screens and hooks (see the feature map below)                                                                                                                   | `api/`, `auth/` (context + pure modules), `deepLinks/` route types, `components/`, `theme/`, `shared/`, `Constants/`, `types/` |
| `components/`        | Shared UI primitives used by 2+ features (`Badge`, `HomeButton`, `SimpleCard`)                                                                                                | `theme/`, `shared/`, `types/`, `app/navigationTypes`                                                                           |
| `api/`               | Transport (typed client), TanStack Query client/provider, cache lifecycle, Zod schemas, the frozen legacy helpers                                                             | `Constants/`, `auth/` token adapter seam, `monitoring/` reporting hook                                                         |
| `auth/`              | Firebase initialization, session state machine, profile loader, `AuthProvider`, provider sign-in/linking + provisioning orchestration (P0.9), deletion orchestration + wiring | `api/` (typed client), `Constants/`, `monitoring/`, `theme/` (provider fallback styling)                                       |
| `versionGate/`       | Version policy evaluation + gate UI                                                                                                                                           | `Constants/`, `monitoring/` (telemetry), native Remote Config adapter                                                          |
| `deepLinks/`         | Link parsing/validation, coordination, intake, delivery provider                                                                                                              | `auth/` (session context), `versionGate/` (render state), `app/navigationTypes`                                                |
| `monitoring/`        | Reporter + scrubbing + classification, error boundaries, connectivity, Sentry transport                                                                                       | `Constants/`; the Sentry SDK is imported ONLY in `monitoring/sentryTransport.ts`                                               |
| `theme/`             | Palette constants, shared styles, theme token structure + provider                                                                                                            | `react-native` only                                                                                                            |
| `shared/`            | Pure helpers with no domain owner (`utils.ts`)                                                                                                                                | `types/`                                                                                                                       |
| `Constants/`         | `env.ts`: Zod-validated `EXPO_PUBLIC_*` configuration                                                                                                                         | Nothing in the app                                                                                                             |
| `types/`             | Shared type definitions                                                                                                                                                       | Nothing in the app                                                                                                             |

Rules that keep the graph acyclic and reviewable:

- **Features may consume another feature's domain hooks or reusable UI.**
  The catalog uses the beers data hooks, social uses the library hooks and
  search button, and the tab shell composes screens from several features.
  Avoid importing helpers declared inside another feature's screen. The
  remaining screen-to-screen helper imports are listed below.
- **Infrastructure must stay independent of screen and app composition
  implementations.** Shared navigation types in `app/navigationTypes.ts`
  are a type-only dependency for deep links, features and shared components.
- **Pure modules stay pure.** `auth/session.ts`, `auth/profile.ts`,
  `auth/deletion.ts`, `auth/providers.ts` (P0.9),
  `auth/provisioning.ts` (P0.9), `deepLinks/parse.ts`,
  `deepLinks/coordinator.ts`, `versionGate/policy.ts`,
  `monitoring/classify.ts` and friends take injected dependencies
  and import no React Native / Firebase code — that is what lets
  the node suites in `scripts/` exercise them headlessly. Do not
  add platform imports to them. Native SDKs (Google Sign-In, Apple
  authentication) are loaded only inside the wiring adapters
  (`auth/providersClient.ts`), lazily, so binaries without the
  native modules degrade instead of crashing.
- **App runtime config is read through `Constants/env.ts`.** Expo build
  config and test tooling resolve their own environment inputs.

### Feature map

| Feature                 | Contents                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `features/auth/`        | `LoginScreen`, `CreateNewAccount`, `CompleteProfile` (P0.9)                                      |
| `features/home/`        | `HomeScreen`, `BottomTabNavigator` (the tab shell)                                               |
| `features/account/`     | `ProfileScreen`, `AccountScreen`, `DeleteAccountButton`                                          |
| `features/catalog/`     | `CategoryScreen`, `BeerScreen`, `BreweryScreen`                                                  |
| `features/search/`      | `SearchScreen`, `SearchUsersScreen`, `SearchUsersButton`, `useSearchFilter`                      |
| `features/collections/` | `AllCollectionsScreen`, `CollectionScreen`                                                       |
| `features/social/`      | `FriendScreen`, `OtherUserScreen`, `NotificationsScreen`                                         |
| `features/library/`     | `YourBeersScreen`, `YourBadgesScreen`, `useYourBeers`, `useYourBadges`                           |
| `features/beers/`       | The P0.3 data-layer reference: endpoint factories, query keys, hooks, mutations (no screens yet) |

## Entry points and provider order

`index.ts` initializes monitoring first (so even a first-render
failure is captured), then registers `App`. `App.tsx` renders
`AppProviders` around `RootNavigator`. The provider order is
load-bearing and is pinned by
`__tests__/app/AppProviders.test.tsx`:

0. `ThemeProvider` — styling boundary; outermost so anything can
   consume tokens. Currently a passthrough (see "Theme boundary").
1. `QueryProvider` — owns the Query client; its cache-isolation
   wiring must be live before auth starts emitting session changes.
2. `DeepLinkIntake` — above the gate so links are captured (and
   held) while the gate blocks.
3. Outer error boundary (`root`) — a gate/banner-layer crash must
   not kill the app.
4. `ConnectivityProvider` — connectivity state + offline banner,
   above the gate.
5. `VersionGate` — while it blocks, everything inside it is
   unmounted: no screens, no auth, no navigation. Fails open.
6. Inner error boundary (`app`) — screen crashes are contained here
   so they can never take down the gate, and the gate never masks a
   crash.
7. `CrashTestTrigger` — dev-only; renders null unless enabled.
8. `AuthProvider` — the session model; inside the gate by design.
9. `NavigationContainer` — no `linking` prop, ever (deep links are
   owned by `deepLinks/`).
10. `DeepLinkProvider` — inside the container; attaches the
    navigation sink and delivers held links once the gate and
    sign-in allow.

## State ownership

- **Identity** is Firebase Auth and only Firebase Auth. The session
  is the explicit state machine in `auth/session.ts`
  (`initializing` / `signedOut` / `signedIn` / `recoverableFailure`),
  exposed by `auth/AuthContext.tsx`. A failed profile or API request
  never changes the session and never signs the user out.
- **Profile / server state** belongs to TanStack Query and the typed
  API client (`api/`), consumed through domain hooks in
  `features/<domain>/`. Query keys come from the factories in
  `features/<domain>/keys.ts` and are scoped by Firebase UID; the
  cache is cleared on sign-out and account switch
  (`api/cacheIsolation.ts`) and is never persisted to device
  storage. Server-authoritative state (badges, stamps, completion)
  is never fabricated optimistically.
- **Legacy server state**: screens that predate the data layer still
  fetch through `api/legacyRequests.ts` (frozen — no new functions)
  or the legacy hooks in `features/library/` and
  `features/catalog/`. They hit the same endpoints with the same
  contracts; migration to the typed layer proceeds endpoint by
  endpoint per `docs/api-and-data.md`.
- **UI state** is local React state in the screen/feature that owns
  it. There is no global UI store; do not add one without a
  demonstrated need (hub §13.1).
- **Link state** (the held destination for a signed-out or gated
  user) belongs to the deep-link coordinator (`deepLinks/`), never
  to screens.

## Boundaries

- **API**: all new transport goes through `api/client.ts` (typed,
  Zod-validated, normalized errors, cancellation/timeouts). Screens
  and hooks never call `fetch` directly in new code. See
  `docs/api-and-data.md`.
- **Configuration**: `Constants/env.ts` validates `EXPO_PUBLIC_*`
  variables at startup and fails with an actionable error. Build
  profiles/channels live in `eas.json`; see
  `docs/environments-and-builds.md`.
- **Monitoring**: everything reportable goes through `monitoring/`
  (scrubbed, classified; expected states are not errors). See
  `docs/error-monitoring-and-recovery.md`.
- **Navigation**: React Navigation (native-stack + bottom-tabs),
  retained by decision. The route table is `app/RootNavigator.tsx`;
  route names are a product contract shared with
  `deepLinks/routes.ts` — change them together, deliberately.
- **Deep links**: one pipeline (`deepLinks/`): parse → validate →
  coordinate → deliver exactly once, after gate + sign-in allow.
  See `docs/deep-links.md`.
- **Theme**: `theme/` is the styling boundary. It owns the palette
  constants, the shared style objects, and the token structure
  (`theme/theme.ts`: semantic roles mapped onto the current
  palette). `ThemeProvider`/`useTheme` are the consumption pattern.
  **P0.10 owns the full styling system**: token values, additional
  categories (typography, spacing, radii, motion), component
  variants, and screen migration. Until then: no new palette, no
  screen restyles in unrelated PRs, and no second styling approach.

## Worked example: adding a feature

Adding, say, a "breweries near me" screen:

1. Create `features/breweries/` with the screen component.
2. Add its endpoint factory, query keys, and hooks in the same
   folder, following `features/beers/` (`api.ts`, `keys.ts`,
   `hooks.ts`, `mutations.ts`): the factory builds requests for
   `api/client.ts`; hooks wrap `useQuery`/`useMutation` with the
   key factory; the screen consumes only the hooks.
3. Register the route in `app/RootNavigator.tsx` and its params in
   `app/navigationTypes.ts`. If the screen should be deep-linkable,
   add the route to `deepLinks/routes.ts` with validation + tests.
4. Add scenario coverage in `scripts/` for pure logic and a Jest
   test in `__tests__/breweries/` for rendering-critical behavior.
5. Run the full check list (AGENTS.md). New files are under the
   repo-wide lint/format gates automatically — there are no exempt
   directories.

## Migration decisions made in P0.8

- The V1 folders `screens/`, `Controllers/`, `Models/`, and
  `Styles/` were dissolved rather than renamed wholesale: screens
  and their hooks moved into `features/<domain>/`; the auth provider
  moved to `auth/AuthContext.tsx`; Firebase initialization moved to
  `auth/firebase.tsx`; legacy payload types moved to
  `types/models.ts`; the frozen legacy request helpers moved to
  `api/legacyRequests.ts`; palette and shared styles moved to
  `theme/`.
- The P0.3–P0.6 module names (`api/`, `auth/`, `versionGate/`,
  `deepLinks/`, `monitoring/`, `features/beers/`) were deliberately
  NOT renamed: they already carry the architecture's meaning, the
  node test harnesses compile them by path, and renaming them would
  be churn, not architecture.
- Provider composition and the navigator were extracted from
  `App.tsx` into `app/` instead of adopting a framework-level
  router: React Navigation is retained by decision (hub §14.2).
- Dead code was deleted, not archived: `useLocalStorage`
  (AsyncStorageHelper), `useCategory` (CategoryController), the
  `Constants/` images re-export, and `getScreenNameFromPath` had no
  callers.

## Remaining exceptions

- `features/account/AccountScreen.tsx` reuses the profanity matcher exported
  by the signup screen. If that shared validation changes, give the matcher
  a separate module rather than adding exports to the screen.
- Library fetch results belong to the requested profile. Changes in
  focus or profile discard superseded responses. The friend profile
  remounts when the route's profile ID changes so its local state stays scoped.

- **`features/search/SearchUsersScreen.tsx` imports `getUser` from
  `features/home/HomeScreen.tsx`** — a cross-feature import of a
  helper that lives in a screen. It predates P0.8 and was left in
  place deliberately: the right fix is migrating both callers to
  the typed profile query (`features/beers/` pattern), not moving
  the helper sideways. Tracked as migration work in
  `docs/api-and-data.md`.
- **Legacy fetch hooks** (`features/library/useYourBeers.ts`,
  `useYourBadges.ts`, parts of `features/catalog/BeerScreen.tsx`,
  and `api/legacyRequests.ts` callers) still call `fetch` directly
  against the same endpoints. This is the documented legacy layer,
  not a pattern for new code; it shrinks endpoint by endpoint.
- **`auth/AuthContext.tsx` `checkUserExists`** still posts to
  `/userexists/` with a raw `fetch` (the endpoint predates the typed
  client's contract; see the discrepancy list in
  `docs/api-and-data.md`). Since P0.9 its only consumer is the
  signup screen's availability check; the login screen's preflight
  use was removed (it gated identity on API reachability and leaked
  account existence — see `docs/auth-and-account-deletion.md`).

## Extension rules

- New domain UI/hooks → `features/<domain>/`. New shared UI →
  `components/` (only once a second feature needs it). New pure
  helper with no owner → `shared/`. New transport → `api/` via the
  typed client. New identity behavior → `auth/`, keeping the pure
  modules pure.
- A new top-level folder needs a demonstrated need and an update to
  this document in the same PR.
- Every directory is under the repo-wide quality gates (zero lint
  errors/warnings, Prettier, strict tsc, the suites). There are no
  exempt legacy areas; if a check cannot pass, the code changes —
  the gate does not.
