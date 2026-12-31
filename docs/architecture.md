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
  RootNavigator.tsx      the outer stack route table
  navigationTypes.ts     RootStackParamList + screen prop types
features/<domain>/       screens, feature hooks, feature components
api/                     typed API client, query client, schemas
auth/                    Firebase identity: init, session, profile,
                         provider, provider sign-in + linking and
                         profile provisioning (P0.9), account deletion
versionGate/             Remote Config version policy (P0.3a)
deepLinks/               the one inbound-link pipeline (P0.5)
monitoring/              error reporting, boundaries, connectivity
analytics/               Firebase Analytics: closed taxonomy,
                         scrubbing, client, transports (P0.11)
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

| Folder               | Owns                                                                                                                                                                            | May depend on                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`               | Composition: providers, navigator, navigation types                                                                                                                             | Everything below (it is the composition root)                                                                                                                                                      |
| `features/<domain>/` | That domain's screens and hooks (see the feature map below)                                                                                                                     | `api/`, `auth/` (context + pure modules), `analytics/` (the `analytics` singleton only — never a vendor SDK), `deepLinks/` route types, `components/`, `theme/`, `shared/`, `Constants/`, `types/` |
| `components/`        | Shared UI: the P0.10 primitives (`Button`, `AppText`, `Card`) plus shared components (`Badge`, `SimpleCard`)                                                                    | `theme/`, `shared/`, `types/`, `app/navigationTypes`                                                                                                                                               |
| `api/`               | Transport (typed client), TanStack Query client/provider, cache lifecycle, Zod schemas, the frozen legacy helpers                                                               | `Constants/`, `auth/` token adapter seam, `monitoring/` reporting hook                                                                                                                             |
| `auth/`              | Firebase initialization, session state machine, profile loader, `AuthProvider`, provider sign-in/linking + provisioning orchestration (P0.9), deletion orchestration + wiring   | `api/` (typed client), `Constants/`, `monitoring/`, `theme/` (provider fallback styling)                                                                                                           |
| `versionGate/`       | Version policy evaluation + gate UI                                                                                                                                             | `Constants/`, `monitoring/` (telemetry), `analytics/` (gate outcome events), native Remote Config adapter                                                                                          |
| `deepLinks/`         | Link parsing/validation, coordination, intake, delivery provider                                                                                                                | `auth/` (session context), `versionGate/` (render state), `app/navigationTypes`                                                                                                                    |
| `monitoring/`        | Reporter + scrubbing + classification, error boundaries, connectivity, Sentry transport                                                                                         | `Constants/`; the Sentry SDK is imported ONLY in `monitoring/sentryTransport.ts`                                                                                                                   |
| `analytics/`         | Analytics client + scrubbing + taxonomy, screen tracking, native Analytics transport                                                                                            | `Constants/` (lazy, in the wiring only — see below); the Analytics SDK is imported ONLY in `analytics/analyticsTransport.ts`                                                                       |
| `theme/`             | The design-token system: primitive palette, non-color scales, semantic themes for both appearances, the selection provider; legacy colors/styles surface for unmigrated screens | `react-native` only                                                                                                                                                                                |
| `shared/`            | Pure helpers with no domain owner (`utils.ts`)                                                                                                                                  | `types/`                                                                                                                                                                                           |
| `Constants/`         | `env.ts`: Zod-validated `EXPO_PUBLIC_*` configuration                                                                                                                           | Nothing in the app                                                                                                                                                                                 |
| `types/`             | Shared type definitions                                                                                                                                                         | Nothing in the app                                                                                                                                                                                 |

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
  `monitoring/classify.ts` and friends, and `analytics/events.ts`,
  `analytics/client.ts`, `analytics/transports.ts`,
  `analytics/navigation.ts`, `analytics/policy.ts` (P0.11) take
  injected dependencies and import no React Native / Firebase code
  — that is what lets the node suites in `scripts/` exercise them
  headlessly. Do not add platform imports to them. Native SDKs
  (Google Sign-In, Apple authentication) are loaded only inside
  the wiring adapters (`auth/providersClient.ts`), lazily, so
  binaries without the native modules degrade instead of crashing;
  the same applies to the Analytics SDK, loaded only inside
  `analytics/analyticsTransport.ts`. The analytics wiring
  (`analytics/index.ts`) reads `Constants/env.ts` lazily inside
  `initAnalytics()` — never at module load — so importing the
  `analytics` singleton from screens can never throw at load time.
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
| `features/collections/` | `AllCollectionsScreen`, `CollectionScreen`, typed collection API and query hooks                 |
| `features/social/`      | `FriendScreen`, `OtherUserScreen`, `NotificationsScreen`                                         |
| `features/library/`     | `YourBeersScreen`, `YourBadgesScreen`, `useYourBeers`, `useYourBadges`                           |
| `features/beers/`       | The P0.3 data-layer reference: endpoint factories, query keys, hooks, mutations (no screens yet) |

## Entry points and provider order

`index.ts` initializes monitoring first (so even a first-render
failure is captured), then registers `App`. `App.tsx` renders
`AppProviders` around `RootNavigator`. The provider order is
load-bearing and is pinned by
`__tests__/app/AppProviders.test.tsx`:

0. `SafeAreaProvider` — publishes device insets to shared screen
   layouts and native screens.
1. `ThemeProvider` — styling boundary; resolves the active theme
   (light by default; see "Styling and the design system").
2. `QueryProvider` — owns the Query client; its cache-isolation
   wiring must be live before auth starts emitting session changes.
3. `DeepLinkIntake` — above the gate so links are captured (and
   held) while the gate blocks.
4. Outer error boundary (`root`) — a gate/banner-layer crash must
   not kill the app.
5. `ConnectivityProvider` — connectivity state + offline banner,
   above the gate.
6. `VersionGate` — while it blocks, everything inside it is
   unmounted: no screens, no auth, no navigation. Fails open.
7. Inner error boundary (`app`) — screen crashes are contained here
   so they can never take down the gate, and the gate never masks a
   crash.
8. `CrashTestTrigger` — dev-only; renders null unless enabled.
9. `AuthProvider` — the session model; inside the gate by design.
10. `NavigationContainer` — no `linking` prop, ever (deep links are
    owned by `deepLinks/`).
11. `DeepLinkProvider` — inside the container; attaches the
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
- **Analytics**: every analytics event goes through the
  `analytics` singleton (`analytics/`), on success paths only, and
  only with a name and parameters from the closed taxonomy in
  `analytics/events.ts` (closed enums / booleans / finite numbers —
  no free text, no identity, no payloads). Never import the
  Analytics SDK outside `analytics/analyticsTransport.ts`, never
  call `setUserId` or set user properties, and never let analytics
  block or delay auth, navigation, or API behavior — every call is
  fire-and-forget behind the never-throw client. Screen views come
  only from the single listener in `app/AppProviders.tsx`. See
  `docs/analytics.md`.
- **Navigation**: React Navigation (native-stack + bottom-tabs). The
  outer stack in `app/RootNavigator.tsx` owns authentication and the
  UID-scoped authenticated shell. `features/home/BottomTabNavigator.tsx`
  owns four independent native stacks: Home, Discover, Updates and
  Passport. Native stack headers are hidden because screens use the
  shared `components/StackScreenHeader.tsx` for one contextual back arrow,
  a serif route title and an optional right action. Tab roots have no Back.
  Shared detail components are registered in each stack so Back
  returns to the source and the tabs stay visible. Switching tabs retains
  each stack; reselecting the active tab uses React Navigation's pop-to-root
  behavior. Android Back first unwinds the current stack, then tab history.
  Removing or changing the signed-in UID removes its shell and its histories;
  the separate query-provider auth listener clears cached data. Route types
  are in `app/navigationTypes.ts`; link destinations are in
  `deepLinks/routes.ts` and must remain consistent with the registered screens.
- **Deep links**: one pipeline (`deepLinks/`): parse → validate →
  coordinate → deliver exactly once, after gate + sign-in allow.
  See `docs/deep-links.md`.
- **Theme**: `theme/` is the styling boundary and `ThemeProvider` /
  `useTheme` are the only consumption pattern. The full system —
  layers, token categories, primitives, adoption rules, and the
  light/dark design — is specified in "Styling and the design
  system" below. No second styling approach may be introduced.

## Styling and the design system (P0.10)

P0.10 established HOW styling is authored and shared. The Heritage
redesign subsequently approved the semantic Day/Night palette and
the existing device-appearance behavior. This section records the
design-system boundary and the remaining legacy migration scope.

### Inventory findings (December 2026, pre-P0.10)

- 30 `StyleSheet.create` calls across features/components/app and
  the P0.3a–P0.6 modules; 21 inline `style={{...}}` objects in
  5 files.
- The P0.8 theme skeleton was structurally present but UNCONSUMED:
  25 files imported raw constants from `theme/colors.ts` directly
  and zero files called `useTheme()`. `theme/styles.ts`
  (`standardStyles`) had 6 consumers.
- Hard-coded color outside `theme/` was mostly named colors, not
  hex: "white" ×44, "black" ×27, "red" ×6, "gray" ×6,
  rgba(0,0,0,0.5) ×3, plus 11 hex literals (five of them
  `shadowColor: "#000"`).
- Spacing is dominated by 10 (64 uses), then 12, 15, 20, 8, 5, 24.
  Radii are dominated by 5 (26 uses). Font sizes are overwhelmingly
  window-relative (`Dimensions.get(...)`: 72 of 76 declarations);
  fixed sizes exist mainly in the version-gate and monitoring
  surfaces. `fontWeight` is "bold" almost everywhere (×50).
- Platform styling exceptions: essentially none — no
  `Platform.select` for styles anywhere; the only platform split
  is the standard shadow (iOS) vs `elevation` (Android) pairing.
  No `StatusBar` component exists; system chrome follows
  `app.json`'s `userInterfaceStyle: "automatic"`. The custom header in
  `app/RootNavigator.tsx` hard-codes the navy bar + white title.
- The app has no tokenized animation: no `Animated` /
  `LayoutAnimation` usage in UI code; loading is the native
  `ActivityIndicator`.
- Before the Heritage semantic palette, the brand red and brand
  navy both served as primary actions in different surfaces, and
  error text used two reds. Remaining legacy screens retain their
  local colors until their scoped migration.

### The chosen approach

**Typed semantic design tokens in `theme/`, consumed via
`StyleSheet.create` and a small set of shared primitives.** This
was the implementation plan's recommendation (§14.6); the
alternatives were evaluated and rejected for this codebase:

- **Utility classes (NativeWind/Tailwind)**: would add a styling
  dependency and a second authoring model on top of the existing
  StyleSheet code, its class strings cannot express the
  window-relative sizing the legacy screens depend on, and token
  typing at component boundaries is weaker (arbitrary values are a
  feature of the model). No concrete need justifies it.
- **Status quo (ad hoc StyleSheet + literal values)**: this is
  what the inventory measured — duplicated values, an unconsumed
  theme boundary, and no appearance capability. Rejected by the
  inventory itself.

No styling library was added; the system is plain TypeScript +
React Native, so nothing new sits between a token and a style.

### Layers and token categories

```
theme/palette.ts   raw values, named by hue — THEME-INTERNAL.
                   Nothing outside theme/ imports it.
theme/tokens.ts    non-color scales (closed `as const` sets).
theme/theme.ts     semantic themes: role → palette reference,
                   for light and dark appearances.
components/        primitives consume ONLY semantic roles and
                   token keys, via useTheme().
screens            consume roles via useTheme() or primitives;
                   screen-local styles stay local (below).
```

Semantic color roles (`ThemeColors` in `theme/theme.ts`) are named
by purpose: `background`, `surface`, `surfaceMuted`,
`surfaceInverse`, `primary`/`primaryText`, `highlight`/
`highlightText`, `title`, `brandInk`, `textPrimary`, `textSecondary`,
`textDisabled`, `textInverse`, `danger`/`dangerText`, `border`,
`borderMuted`, `divider`, `overlay`, `inputBorder`,
`inputPlaceholder`, `accentTryLike`, `accentEarned`,
`accentEarnedText`, `success`/`successText`, and `shadow`. Heritage
Day/Night values are recorded in `docs/heritage-theme.md`. Roles
without an approved value (`warning`, a distinct `link` role, an
input background fill) remain absent.

Non-color scales (`theme/tokens.ts`): `fontSizes`, `fontWeights`,
`lineHeights`, `spacing`, `radii`, `borderWidths`, `sizing`
(includes the 48pt minimum touch target), `elevation` (the two
shadow treatments the app uses, as named presets carrying both the
iOS shadow fields and the Android `elevation`), and `motion`
(which today contains only `durations.none`: the app animates
nothing, and the first animated component adds its durations here
with its design decision).

Typing rule: token sets are `as const` objects and primitive props
accept token KEYS (`padding="md"`, `color="danger"`,
`variant="primary"`), so an arbitrary value fails typechecking at
the shared-component boundary.

### Shared primitives (`components/`)

- **`Button`** — variants `primary` and `highlight` (Heritage header
  colors), `danger`, `ghost` (text-only), mapped to semantic
  roles; 48pt minimum target from `sizing`. States: `loading`
  (spinner in the variant's text color, presses blocked, busy +
  disabled accessibility state, the button's label announces the
  loading label) and `disabled` (presses blocked, state reported;
  deliberately NO visual treatment — the app has never had one,
  and inventing one is a design decision).
- **`AppText`** — variants `display`, `title`, `body`, `bodySmall`,
  `button`, and `plain` (no step: for window-relative legacy text
  whose rendered size must not change; tokens still own its color
  and weight). Color is a semantic role key; weight is a token key.
- **`Card`** — surface role + elevation preset + radius/spacing
  keys. Its defaults reproduce the legacy `basicCard` treatment.
- **`ScreenLayout`** — shared safe-area scroll surface for form and
  settings screens. It keeps taps available while the keyboard is
  open, dismisses on drag, and avoids the keyboard on iOS. The app
  mounts `SafeAreaProvider` once at the root.
- **Text scaling** — meaningful headings, explanatory copy, fields and
  shared action labels follow system text size. Use wrapping and flexible
  content heights, and stack competing controls as text enlarges. Route
  titles and decorative initials fit their available width at accessibility
  sizes. The auth wordmark and space-constrained tab captions retain a
  130% cap. Tab accessibility labels retain the full destination names.
  Do not cap content text to make a fixed layout fit.
- No text-field primitive exists yet: inputs are screen-local in
  the auth screens today, and the migrated slice needed none. The
  `inputBorder` / `inputPlaceholder` roles exist for the auth
  screens' migration, which is when the primitive should be built.

Ownership: primitives live in `components/` and are owned by the
design system (changes to them are design-system changes, reviewed
like token changes). `Badge` and `SimpleCard` are shared
components, not primitives; `SimpleCard` is migrated (below),
`Badge` is not yet.

### Light/dark design

- `AppearanceMode` is `"light" | "dark"`. `theme/theme.ts` exports
  a structurally complete `Theme` for BOTH modes: the dark theme
  defines every semantic role the light theme defines (the
  `ThemeColors` interface is the contract; a test asserts key-set
  equality and shared non-color scales).
- Both themes use the approved Heritage Day/Night semantic values.
- Selection is centralized in `ThemeProvider`
  (`theme/ThemeProvider.tsx`), the only place appearance is
  resolved. Precedence: (1) the explicit `appearance` prop when
  provided (the override seam for tests and a future persisted
  user preference), (2) the device appearance via React Native's
  `useColorScheme()`, (3) `"light"` when the system reports no
  preference. The app passes nothing, so **the app follows the
  device appearance**. Consumers never branch on appearance; they
  read roles via `useTheme()` / `useAppearanceMode()`.
- `app.json`'s `userInterfaceStyle` is `"automatic"`. Theme-aware
  screens and primitives follow the device palette; legacy-colored
  screens remain listed in `docs/heritage-theme.md` until their own
  scoped migration.

### Migration boundary

Migrated in P0.10 (the demonstration slice): the shared
`SimpleCard`, version-gate screens (`versionGate/UpdateScreens.tsx`),
and the PR #63 Home, Discover, and Passport screens. The Heritage
theme applies to these token-based surfaces and the tab bar. The
first Heritage theme PR does not migrate legacy-colored screens;
the explicit list is maintained in `docs/heritage-theme.md`.
`Badge`, `theme/styles.ts` consumers, and the `RootNavigator` header
also remain outside this slice. Rules for ongoing migration:

- New code consumes roles/tokens from day one; no new imports of
  `theme/colors.ts` constants or `theme/styles.ts`.
- A screen migrates when it is next touched for feature work:
  colors become roles, shared patterns become primitives, and
  screen-specific styles stay local (a style is shared only when a
  second consumer exists — the `components/` rule).
- Window-relative typography stays local until a design decision
  replaces it; the `AppText` `plain` variant exists for exactly
  that transition.
- Off-scale spacing values (e.g. 15, 28) stay local; the scale is
  extended only when a value recurs across screens.

### Exceptions kept deliberately

- `theme/colors.ts` and `theme/styles.ts` remain as the legacy
  surface for unmigrated screens. Their values are unchanged
  (colors are now sourced from `theme/palette.ts` so each raw
  value is written down once).
- The monitoring error boundary retains its local utility layout.
  Connectivity and auth notice banners consume `surfaceInverse` and
  `textInverse`; the crash-test trigger consumes `danger` and
  `dangerText` from the appearance theme.
- `components/HomeButton.tsx` is entirely commented-out dead code
  (pre-existing); it is not part of the system and is left for a
  cleanup change, not silently deleted here.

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
- **Legacy fetch paths** in parts of `features/catalog/BeerScreen.tsx`
  and remaining `api/legacyRequests.ts` callers still call `fetch`
  directly. Library reads now use the typed client and query hooks in
  `features/library/`; new code continues to follow the typed path.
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
  modules pure. New analytics event → `analytics/events.ts`
  (closed taxonomy + scrubbing) with a call site that logs only on
  success, and an inventory-table row in `docs/analytics.md` —
  never a direct SDK call, never a new parameter shape without a
  schema entry, never identity or free text.
- A new top-level folder needs a demonstrated need and an update to
  this document in the same PR.
- Every directory is under the repo-wide quality gates (zero lint
  errors/warnings, Prettier, strict tsc, the suites). There are no
  exempt legacy areas; if a check cannot pass, the code changes —
  the gate does not.
