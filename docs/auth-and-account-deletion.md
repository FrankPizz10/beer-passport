# Authentication, session lifecycle, and account deletion

How identity, session state, profile data, and account deletion work
after P0.4. The short version: **Firebase Auth is the identity; the
backend profile is data; the two fail independently; and account
deletion is a verified, ordered, resumable flow — never a pair of
unconditional calls.**

Code map:

| Concern | Where |
|---|---|
| Firebase initialization (deterministic, recorded outcome) | `Models/firebase.tsx` |
| Session state machine (pure) | `auth/session.ts` |
| Session provider + profile wiring | `Controllers/AuthContext.tsx` |
| Profile loading (pure loader, injected fetcher) | `auth/profile.ts` |
| Deletion orchestration (pure, injected deps) | `auth/deletion.ts` |
| Deletion wiring (typed client, Firebase, stage store) | `auth/deletionClient.ts` |
| Deletion UI | `screens/DeleteAccountButton.tsx` |
| Token adapter for the API client | `api/auth.ts` |
| Query cache isolation on identity change | `api/cacheIsolation.ts` |

## Session states

The session is an explicit state machine (`auth/session.ts`), exposed
by `AuthContext` as `session`. Consumers must read it instead of
inferring authentication from profile data, backend reachability, or a
nullable user alone.

| State | Meaning |
|---|---|
| `initializing` | Cold start; the Firebase observer has not reported yet. Not the same as signed out. |
| `signedOut` | The observer confirmed there is no user. |
| `signedIn` | The observer confirmed a user; the state carries the Firebase `uid`, the authoritative identity for the whole app. |
| `recoverableFailure` | Firebase Auth itself failed to initialize (bad config, native module, persistence). The provider renders a recovery screen with a retry instead of the app. |

Rules:

- The Firebase observer is subscribed **exactly once** for the
  provider's lifetime. Unrelated state changes never resubscribe it
  (pre-P0.4, the effect depended on mutable context state and
  re-subscribed constantly, re-running its backend gating each time).
- Initialization runs once in `Models/firebase.tsx` and its outcome is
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
`loading`, `loaded`, `error` — exposed on the context as `profile`,
with `retryProfile()` for recovery.

- Backend outage ⇒ profile `error` (retryable); the session stays
  `signedIn` with the same UID. Pre-P0.4, the auth observer gated
  `setUser` on a successful backend fetch, so an outage silently
  discarded the identity.
- Results are generation-guarded: a late completion for a previous
  account is dropped, never rendered under a new session.
- `HomeScreen`'s own `getUser()` helper still exists for that screen's
  local data; it no longer participates in authentication.

`serverConnected` on the context is now only a display hint for the
auth screens (they warn before attempting sign-in). It is probed
independently of the observer and gates nothing about identity.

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

## Account deletion

Implemented by `AccountDeletionFlow` (`auth/deletion.ts`), wired by
`auth/deletionClient.ts`, surfaced by `screens/DeleteAccountButton.tsx`.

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

### Partial failure

If step 1 succeeded but step 2 fails, the state is `partialFailure`
and says exactly that: account data deleted, sign-in still present.
Retry resumes at step 2 only. This matters because **the backend step
is not idempotent**: a repeat `DELETE /api/users/` after the row is
gone fails in the middleware (401), so re-running it could never
succeed. The persisted stage marker makes a retry after an app
restart resume at the identity step as well.

Known limitation: if the stage marker is lost (app data cleared)
after the backend step completed, a fresh flow will attempt the
backend step, receive the middleware 401, and land in `backendFailed`;
the response cannot distinguish "already deleted" from
"unauthorized". Resolving that state today requires support
verification. A backend change (an idempotent deletion endpoint, or a
deletion-status read) would close this gap; it is a cross-repo
follow-up, not something the client may guess at.

### Recent-login requirement

Firebase may reject identity deletion with
`auth/requires-recent-login`. The flow then enters
`requiresReauthentication`: the user re-authenticates with their
existing email/password credential (`reauthenticateWithCredential`)
and the flow resumes at the identity step. A failed re-authentication
keeps the flow in that state with the error shown. If Firebase still
demands a recent login after a successful re-authentication, the flow
ends in the terminal `failed` state with support guidance rather than
looping. Accounts without a password credential (no `password`
provider on the user) cannot re-authenticate in the client; that case
is also terminal with the same guidance. Social sign-in itself is
follow-up work (§14.1); email/password is the only credential the app
issues today.

### Registration rollback

Account creation has a related two-system problem: if the Firebase
identity is created but the backend profile POST fails,
`CreateNewAccount` now deletes the just-created identity explicitly as
part of the sign-up flow (and reports if even that fails). Pre-P0.4
this happened as a side effect of a context flag inside the auth
observer; it is a deliberate step now.

## Tests

`npm run test:auth` (`scripts/test-auth.mjs`) covers the session
machine, profile separation, cache coordination, expired-token and
outage paths through the real API client, and the full deletion state
machine against mocked dependencies — including backend rejection,
unverifiable responses, partial failure and resume, the persisted
stage, and the recent-login paths. No test touches a live account;
deletion is never exercised outside mocks.
