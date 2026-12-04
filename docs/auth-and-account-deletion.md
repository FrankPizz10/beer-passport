# Authentication, session lifecycle, and account deletion

How identity, session state, profile data, and account deletion work
after P0.4. The short version: **Firebase Auth is the identity; the
backend profile is data; the two fail independently; and account
deletion is a verified, ordered, resumable flow — never a pair of
unconditional calls.**

Code map:

| Concern                                                   | Where                                      |
| --------------------------------------------------------- | ------------------------------------------ |
| Firebase initialization (deterministic, recorded outcome) | `auth/firebase.tsx`                        |
| Session state machine (pure)                              | `auth/session.ts`                          |
| Session provider + profile wiring                         | `auth/AuthContext.tsx`                     |
| Profile loading (pure loader, injected fetcher)           | `auth/profile.ts`                          |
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
stage, and the recent-login paths. The P1 review fixes added race
scenarios (sign-out or account switch before the backend request,
while it is pending, and after backend success, asserting the other
account's row and identity are never targeted) and
stage-persistence-failure scenarios (in-process continue, combined
failure reporting, and the restart-without-a-marker ambiguity). No
test touches a live account; deletion is never exercised outside
mocks.
