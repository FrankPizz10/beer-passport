# Authentication, session lifecycle, and account deletion

How identity, session state, profile data, and account deletion work
after P0.4, with native Google and Apple sign-in added in P0.9. The
short version: **Firebase Auth is the identity; the backend profile
is data; the two fail independently; provider sign-in never creates
a duplicate identity; and account deletion is a verified, ordered,
resumable flow — never a pair of unconditional calls.**

Code map:

| Concern                                                   | Where                                      |
| --------------------------------------------------------- | ------------------------------------------ |
| Firebase initialization (deterministic, recorded outcome) | `auth/firebase.tsx`                        |
| Session state machine (pure)                              | `auth/session.ts`                          |
| Session provider + profile wiring                         | `auth/AuthContext.tsx`                     |
| Profile loading (pure loader, injected fetcher)           | `auth/profile.ts`                          |
| Provider sign-in orchestration (pure)                     | `auth/providers.ts`                        |
| Provider wiring (native SDKs, Firebase exchange)          | `auth/providersClient.ts`                  |
| Profile provisioning (pure, idempotent)                   | `auth/provisioning.ts`                     |
| Provisioning wiring (typed client)                        | `auth/provisioningClient.ts`               |
| Profile completion screen                                 | `features/auth/CompleteProfile.tsx`        |
| Deletion orchestration (pure, injected deps)              | `auth/deletion.ts`                         |
| Deletion wiring (typed client, Firebase, stage store)     | `auth/deletionClient.ts`                   |
| Deletion UI                                               | `features/account/DeleteAccountButton.tsx` |
| Token adapter for the API client                          | `api/auth.ts`                              |
| Query cache isolation on identity change                  | `api/cacheIsolation.ts`                    |

## Session states

The session is an explicit state machine (`auth/session.ts`), exposed
by `AuthContext` as `session`. Consumers must read it instead of
inferring authentication from profile data, backend reachability, or a
nullable user alone.

| State                | Meaning                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initializing`       | Cold start; the Firebase observer has not reported yet. Not the same as signed out.                                                                         |
| `signedOut`          | The observer confirmed there is no user.                                                                                                                    |
| `signedIn`           | The observer confirmed a user; the state carries the Firebase `uid`, the authoritative identity for the whole app.                                          |
| `recoverableFailure` | Firebase Auth itself failed to initialize (bad config, native module, persistence). The provider renders a recovery screen with a retry instead of the app. |

Rules:

- The Firebase observer is subscribed **exactly once** for the
  provider's lifetime. Unrelated state changes never resubscribe it
  (pre-P0.4, the effect depended on mutable context state and
  re-subscribed constantly, re-running its backend gating each time).
- Initialization runs once in `auth/firebase.tsx` and its outcome is
  recorded: success, or a stored failure retrievable via
  `getFirebaseInitFailure()`. Startup exceptions are never logged and
  swallowed. `retryFirebaseInitialization()` backs the recovery
  screen's retry, and subscriptions made through
  `onFirebaseAuthStateChanged` attach automatically once a retry
  succeeds.
- There is deliberately **no session transition for "API request
  failed"**. API and profile outcomes cannot sign a user out, replace
  their UID, or block the identity.

## Profile loading is separate from authentication

When the session becomes `signedIn`, the provider loads the backend
profile (`GET /api/userbyuid`, through the typed API client, response
validated and its `uid` checked against the session) via the
`ProfileLoader` (`auth/profile.ts`). Profile states: `idle`,
`loading`, `loaded`, `error`, and (P0.9) `missing` — exposed on the
context as `profile`, with `retryProfile()` for recovery.

- `missing` means the profile read answered 404: the identity
  exists but has no profile row yet. That is the normal state right
  after a first provider sign-in or an interrupted signup, and it is
  NOT an error: the auth screens route it to profile completion
  (below), and `retryProfile()` re-checks from `missing` as well as
  from `error`.

- Backend outage ⇒ profile `error` (retryable); the session stays
  `signedIn` with the same UID. Pre-P0.4, the auth observer gated
  `setUser` on a successful backend fetch, so an outage silently
  discarded the identity.
- Results are generation-guarded: a late completion for a previous
  account is dropped, never rendered under a new session.
- `HomeScreen`'s own `getUser()` helper still exists for that screen's
  local data; it no longer participates in authentication.

`serverConnected` on the context is only a display hint for the
auth screens (a non-blocking warning line). It is probed
independently of the observer and gates nothing about identity —
P0.9 removed the login screen's pre-P0.4 habit of hiding the form
when the probe failed (see "Login preflight removal" below).

## Recovery behavior

- **Expired ID token:** the API client (P0.3) force-refreshes once and
  retries once on a 401. If the refresh itself fails, the caller gets a
  typed `authentication` ApiError; the session is untouched and no
  forced re-login occurs. Server authorization is never bypassed: a
  persistent 401 surfaces as an error, not as success.
- **Backend outage:** data calls surface typed errors with retry (the
  Query layer's policy, P0.3); identity and session persist; recovery
  needs no app restart.
- **Sign-out / account switch:** the P0.3 cache isolation consumes the
  same UID transitions the session model produces — in-flight queries
  are cancelled and the entire query cache is cleared, so a previous
  user's data (or a late response from their session) cannot appear
  for the next user. Same-identity transitions (profile retry, token
  refresh) produce no UID change and never clear the cache.

## Provider sign-in (Google and Apple, P0.9)

Native Google sign-in (iOS and Android) and Apple sign-in (iOS)
exchange provider credentials for a Firebase credential and sign in
through Firebase Auth — after which the existing session and profile
flow takes over unchanged. Orchestration is pure and
dependency-injected (`auth/providers.ts`, `ProviderSignInFlow`);
`auth/providersClient.ts` wires the native SDKs and Firebase. The
native modules are loaded lazily inside the adapters: a binary
without them (an older dev client, a platform without the module)
degrades to "provider unavailable" and never crashes; the rest of
auth is unaffected.

- **Google** uses `@react-native-google-signin/google-signin`,
  configured with the web client ID from the P0.2 env layer
  (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` — a public identifier, not a
  secret). Absent that value, Google is reported unconfigured and
  the button renders disabled. On iOS the OAuth flow also needs the
  reversed client ID URL scheme, which the library's config plugin
  reads from `GoogleService-Info.plist` at prebuild time (the file
  is supplied per environment, never committed, and never hardcoded
  into app config). The returned ID token becomes a
  `GoogleAuthProvider` credential for `signInWithCredential`.
- **Apple** uses `expo-apple-authentication` (iOS only; Android
  reports unavailable). Each attempt generates a cryptographic raw
  nonce (via `expo-crypto`): its SHA-256 hash goes to Apple, and the
  Firebase `OAuthProvider("apple.com")` credential is built with the
  identity token and the RAW nonce, per Firebase's documented flow.
  The Sign In with Apple capability is enabled in app config
  (`ios.usesAppleSignIn` plus the library plugin). No Services ID or
  web flow is involved — native iOS sign-in does not need one — and
  Apple on Android is out of scope.
- **First-consent data:** Apple returns the user's name and email
  only on the FIRST authorization (email may be an Apple private
  relay address; relay addresses are ordinary emails for our
  purposes). The flow captures whatever the provider returned at
  that moment into the pending-provisioning context used by profile
  completion. Later sign-ins never assume name or email are present,
  and nothing ever overwrites an existing profile with empty values.
- **Cancellation is not an error.** A dismissed provider sheet (or a
  cancelled Google flow) produces a `cancelled` outcome: no Firebase
  call, no error banner, the form simply becomes editable again.
  Genuine failures map to safe, fixed copy — raw provider or
  Firebase error text (codes, internals) is never shown.
- **Flows are single-flight** and the screens disable every auth
  action while one is in flight, so a double tap cannot start two
  exchanges.
- **Sign-in is never gated on the API.** After the Firebase exchange
  the flow checks for a profile through the typed client only to
  route the user (existing profile, missing profile, or "unknown"
  when the backend is unreachable); an outage cannot fail or block
  the sign-in itself.
- **Sign-out** goes through the flow as well: the Google SDK session
  is cleared best-effort (its failure never blocks), then Firebase
  signs out and the P0.4 cache isolation runs as usual. Pending
  linking/provisioning context is dropped.

**A provider-created identity is not an authorization.** Signing in
with Google or Apple grants nothing server-side: the backend
verifies the Firebase token and any grants on every request, exactly
as for email accounts. Admin access remains owner-controlled and is
never conferred by how an identity was created.

### Account linking and duplicate recovery

Firebase refuses a provider sign-in when the provider's email
already belongs to an account created with a different method
(`auth/account-exists-with-different-credential`). The flow treats
that as a first-class state, not a dead end:

1. The pending credential is captured (in memory only, in the wiring
   layer — it never reaches storage, logs, or analytics) together
   with the email and the account's existing sign-in methods
   (fetched via `fetchSignInMethodsForEmail`).
2. The outcome is `linkingRequired` with copy that tells the user
   the email already has an account and to sign in with the existing
   method first. No new identity is created.
3. When the user then signs in with the existing method (the login
   screen checks for a pending link right after a successful email
   sign-in), `completePendingLink()` links the pending credential
   to that same UID via `linkWithCredential`. From then on both
   methods land on the one account.

Edge cases are explicit outcomes, also covered by tests:
`credential-already-in-use` and `provider-already-linked` resolve
the pending link with an explanation (the provider is already
connected to an account); `auth/requires-recent-login` keeps the
pending link so a fresh sign-in can retry; attempting completion
while signed out leaves the pending link untouched. A pending link
survives only for the life of the screen session — if the user
walks away, the next provider attempt simply re-enters the linking
state, which is safe because no identity was created.

### Login preflight removal

Before P0.9 the login screen called the backend account-existence
check before attempting Firebase sign-in, and replaced the whole
form with an "unable to connect" message whenever the reachability
probe failed. Both behaviors were wrong: the probe blocked Firebase
identity sign-in during a backend outage (the exact failure the
P0.4 model forbids), and an existence check leaks whether an email
is registered. P0.9 removes the preflight from login entirely:
email/password and provider sign-in proceed regardless of API
reachability, the form always renders, and profile loading/recovery
happens through the separate profile path. The outage is shown as a
non-blocking warning line. The signup screen keeps its
username/email availability check because it serves a different,
legitimate purpose — telling a NEW user their chosen username is
taken before they submit — and the server remains the authority (it
re-validates and rejects duplicates at creation). Signup does not
block identity creation on the backend being reachable either: the
availability check is skipped (not failed) when the API cannot be
reached.

## Profile provisioning and recovery (P0.9)

Email signup and first provider sign-in converge on one
provisioning path (`auth/provisioning.ts`, wired by
`auth/provisioningClient.ts`): create the backend profile with the
existing `POST /api/users/` contract — the same fields signup has
always sent (`uid`, `email`, `age`, `user_name`) — and treat the
result deliberately.

**Interrupted provisioning no longer deletes the identity.** Before
P0.9, a failed profile POST after Firebase account creation deleted
the just-created identity as a rollback. That destroyed a valid
identity to paper over a data problem. Now a provisioning failure
keeps the identity, records the pending-provisioning context, and
routes the user to the profile-completion screen
(`features/auth/CompleteProfile.tsx`), which collects the fields
the profile contract requires (username and age, validated exactly
as signup validates them; the email comes from the Firebase
identity) and retries. A provider user whose profile is missing
lands on the same screen automatically, because the profile loader
reports `missing` and the auth screens route on it.

**Retry is idempotent — verified against the server contract.** The
server's create route (verified in the backend source) validates
the verified Firebase token, requires the body's `uid` to equal the
token's UID, and creates the row through Prisma. A repeat POST for
an existing UID fails the unique constraint and returns HTTP 400
`{ Error: "User already exists" }` — it never creates a duplicate
and never returns success for one. The client therefore retries
freely: on that exact duplicate answer it reads the profile back
and confirms the row's `uid` matches the signed-in identity before
reporting success (`alreadyExisted`). A duplicate answer with no
matching row is a `conflict` (support guidance, nothing guessed);
any other validation failure is `rejected` with safe copy (server
error strings are never shown verbatim — one of them is misspelled
upstream and none are written for end users); network and server
failures are `failed` and retryable. The identity is never deleted
by provisioning, on any path.

## Password reset and email verification (confirmed in P0.9 review)

Reviewed against the current code; no defects found, no behavior
changed:

- **Password reset** (login screen): sends Firebase's reset email
  for the entered address. The confirmation is identical whether or
  not the address has an account (a `auth/user-not-found` answer is
  presented as the same "Email Sent!" confirmation), so the reset
  flow does not leak which emails are registered. An empty address
  is rejected locally with guidance.
- **Email verification is not sent at signup** (the send call is
  disabled in `CreateNewAccount`) and **no feature is gated on a
  verified email**. After sign-in, the home screen detects an
  unverified email/password account, explains that verification
  unlocks password resets and account changes, and can send (and
  re-send) the verification email from there; the prompt reflects
  the refreshed `emailVerified` flag after the user reloads the app
  state. Provider-created accounts arrive with provider-verified
  emails and never see the prompt.

## Console setup still owned by Frank

The code is complete, but provider sign-in only works once these
console steps are done (names and places only — no values belong in
the repo):

**Google / Firebase**

1. Firebase Console → Authentication → Sign-in method: enable the
   Google provider.
2. Google Cloud Console → APIs & Services → Credentials: confirm the
   OAuth clients Firebase created (web, iOS, Android). The WEB
   client ID is the value that goes into
   `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for each EAS environment.
3. Register Android fingerprints on the Android OAuth client / in
   Firebase project settings: SHA-1 and SHA-256 for the debug
   keystore, the EAS/upload key, and Play App Signing.
4. Download the refreshed `google-services.json` and
   `GoogleService-Info.plist` and update the EAS file environment
   variables that supply them (they are not committed).

**Apple**

1. Firebase Console → Authentication → Sign-in method: enable the
   Apple provider.
2. Apple Developer → Identifiers: confirm the Sign In with Apple
   capability is enabled on the existing App ID
   (`com.beerpassport`). The entitlement itself ships in app config
   with this change. No Services ID, key, or web domain is needed
   for native iOS sign-in.

**Verification (needs the rebuilt dev client — see the rebuild note
in `docs/environments-and-builds.md`):** sign in with Google on iOS
and Android; sign in with Apple on iOS; cancel each flow and confirm
no error appears; create an email account, then attempt Google
sign-in with the same email and confirm the linking guidance appears
and linking completes after email sign-in; sign out and confirm the
Google account chooser appears fresh on the next attempt.

## Account deletion

Implemented by `AccountDeletionFlow` (`auth/deletion.ts`), wired by
`auth/deletionClient.ts`, surfaced by `features/account/DeleteAccountButton.tsx`.

### The backend contract (verified against the server code)

`DELETE /api/users/` with the user's Firebase ID token:

- The server auth middleware requires a valid token **and** an
  existing database row for the UID; otherwise it answers
  401 `{ message: "Unauthorized" }`.
- On success it deletes the row and returns **HTTP 200 with the
  deleted user row** (which includes `uid`).
- Failures are 500 `{ Error: "Something went wrong" }`.

### Ordering: backend first, identity second — and verified

1. The backend call goes through the typed API client; the response is
   schema-validated and its `uid` must equal the signed-in UID. Any
   failure — HTTP error, network, or an unverifiable response — stops
   the flow in the retryable `backendFailed` state. **The Firebase
   identity is not touched.**
2. The completed step is persisted (AsyncStorage stage marker), then
   the Firebase user is deleted.

Backend-first is the only workable order: the backend step needs a
live identity's token, and its middleware rejects requests once the
row is gone — deleting the identity first would make the backend
deletion unauthenticatable and unverifiable.

### UID binding: the flow only ever acts on the initiating account

The flow is bound to the Firebase UID that initiated it
(`expectedUid`). That UID is passed to every dependency, and before
EACH destructive operation — the backend delete call and the Firebase
identity delete — and before re-authentication, the flow verifies
against the live session (`getCurrentUid()`) that the signed-in user
is still that same UID. The wiring repeats the check at the point of
each real operation (the API client attaches the _current_ user's
token, so an unguarded backend call after a session change would
delete the wrong account's row) and throws `auth/session-changed`,
which the flow treats the same way.

If the check fails — the user signed out, or a different account
signed in, including while the backend request was in flight — the
flow aborts into the `abortedSessionChanged` state and performs no
further destructive call. The state records whether the backend step
had already completed (`backendDeleted`) and whether that completion
is persisted (`stagePersisted`), and its message gives the matching
recovery path (sign back in as the original account; a persisted
stage resumes at the identity step). Another account's backend row
and identity are never targeted, and the flow's completion never
signs out or navigates away a different session that started
meanwhile. As a courtesy, the deletion UI also warns the user to stay
signed in while deletion is in progress; the flow-level checks are
the actual protection.

### Single-flight: one run at a time

Every entry point (`start`, `retry`, `reauthenticateAndResume`) is
single-flight: a synchronous in-flight guard is taken before any
asynchronous work and held until the run settles. This matters
because a run is not in a busy state for its whole life — `start`
first awaits the persisted-stage read, and re-authentication is
awaited in a non-busy state — so overlapping calls (a double tap, a
remount race) could otherwise both slip through and both reach a
destructive step, issuing the non-idempotent backend DELETE twice.
A call that arrives while a run is in flight is ignored, and the
in-flight run's outcome is the flow's final state; `reset` is
likewise refused while a run is in flight.

### Partial failure

If step 1 succeeded but step 2 fails, the state is `partialFailure`
and says exactly that: account data deleted, sign-in still present.
Retry resumes at step 2 only. This matters because **the backend step
is not idempotent**: a repeat `DELETE /api/users/` after the row is
gone fails in the middleware (401), so re-running it could never
succeed. The persisted stage marker makes a retry after an app
restart resume at the identity step as well. `partialFailure` also
carries `stagePersisted`, so when the marker could not be saved (see
below) the message warns that a restart may not resume automatically.

### Stage persistence failure

Persisting the completed backend step (the AsyncStorage stage
marker) can itself fail. That failure is explicit, never swallowed:

- The backend success is recorded in memory for the life of the
  process, and **the backend step is never re-run in-process** once
  its success is known — even if the marker write failed, and even if
  the user re-starts the flow instead of using retry.
- The flow stops in the `stagePersistenceFailed` state, which tells
  the user their account data has been deleted, the progress marker
  could not be saved on this device, and their sign-in still needs
  removal — with an explicit Continue action that proceeds to the
  identity step in-process (the identity step does not depend on the
  persisted marker).
- If the identity step then also fails, `partialFailure` reports both
  facts (`stagePersisted: false` plus the data-deleted /
  identity-remains message).

### The restart-without-a-marker limit (backend dependency)

If the app restarts with NO persisted marker after the backend step
completed (marker write failed and the app was closed, or app data
was cleared), the client cannot know the step already ran. A fresh
flow attempts the backend step and receives the middleware 401 —
which is byte-identical to a genuine authorization failure (the
client's own token refresh already ran). The flow therefore lands in
the dedicated `backendAmbiguous` state: it does NOT delete the
Firebase identity on that unverified backend state, does not blindly
retry, and tells the user their data may already be deleted, to sign
out and back in and try once more, and to contact support if the
message reappears.

**The client cannot resolve this ambiguity safely on its own.**
Closing it requires backend work (cross-repo follow-up, not yet
built): either an **idempotency key** on `DELETE /api/users/` so a
repeat call for an already-deleted row returns a verifiable success,
or a **deletion-status read** the client can check before attempting
the destructive call. Until one of those exists, `backendAmbiguous`
plus support verification is the defined behavior.

### Recent-login requirement

Firebase may reject identity deletion with
`auth/requires-recent-login`. The flow then enters
`requiresReauthentication`: the user re-authenticates with their
existing email/password credential (`reauthenticateWithCredential`)
and the flow resumes at the identity step. A failed re-authentication
keeps the flow in that state with the error shown. If Firebase still
demands a recent login after a successful re-authentication, the flow
ends in the terminal `failed` state with support guidance rather than
looping.

**Known limitation (follow-up, unchanged by P0.9):** re-authentication
supports email/password only. An account with no `password` provider —
which since P0.9 includes accounts created solely with Google or
Apple sign-in — cannot re-authenticate in the client, so if Firebase
demands a recent login during deletion the flow ends in the terminal
state with support guidance. The exact gap: `auth/deletionClient.ts`
builds the re-auth credential only from an email/password prompt.
Closing it means re-authenticating with the account's provider
credential (re-running the provider flow and using its credential
with `reauthenticateWithCredential`) — a deliberate follow-up, not
improvised here, because it must reuse the P0.9 single-flight and
cancellation semantics.

### Registration recovery (superseded in P0.9)

P0.4 made signup delete the just-created Firebase identity when the
backend profile POST failed. P0.9 supersedes that rollback: the
identity is kept and provisioning completes through the recoverable
path described in "Profile provisioning and recovery" above.

## Tests

`npm run test:auth` (`scripts/test-auth.mjs`, 99 scenarios) covers
the session machine, profile separation, cache coordination,
expired-token and outage paths through the real API client, and the
full deletion state machine against mocked dependencies — including
backend rejection, unverifiable responses, partial failure and
resume, the persisted stage, and the recent-login paths. The P1
review fixes added race scenarios (sign-out or account switch
before the backend request, while it is pending, and after backend
success, asserting the other account's row and identity are never
targeted) and stage-persistence-failure scenarios (in-process
continue, combined failure reporting, and the
restart-without-a-marker ambiguity). P0.9 added: the profile
`missing` state and retry from it; Google and Apple exchange
(including the hashed-nonce-to-Apple / raw-nonce-to-Firebase
protocol and first-consent capture); cancellation, unconfigured,
and unavailable paths; profile-check outage tolerance;
single-flight; the full linking state machine; sign-out resilience;
and provisioning idempotency against the verified server contract
(created / already-existed-and-verified / conflict / rejected /
failed). Jest (`__tests__/auth/AuthScreens.test.tsx`) covers the
login screen at the UI boundary: the form renders and submits
during a backend outage with no existence preflight, provider
button availability/busy/cancellation/linking-notice behavior,
pending-link completion after email sign-in, and profile-state
routing. No test touches a live account; deletion and provider
sign-in are never exercised outside mocks.
