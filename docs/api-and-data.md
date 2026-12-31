# API client and data layer

How the app talks to the BeerPassport API (established in P0.3). Read this
before adding an endpoint, a query, or a mutation — and before touching
`api/`, `features/`, or `api/legacyRequests.ts`.

The layering (hub decision §13.1): **screens consume domain hooks; hooks
consume TanStack Query; Query consumes the typed API client.** New code
must not call `fetch` directly, and must not add new functions to
`api/legacyRequests.ts` (the legacy module; see "Remaining legacy migration"
below).

```
screens ──> features/<domain>/hooks.ts ──> @tanstack/react-query
                                              │            │
                                     features/<domain>/api.ts
                                              │
                                         api/client.ts ──> api/errors.ts
                                              │
                              api/auth.ts (Firebase ID token adapter)
                              Constants/env.ts (base URL, P0.2)
```

## The API client (`api/client.ts`)

`ApiClient` wraps native `fetch` (no Axios). The app-wide instance is
`api` in `api/index.ts`, wired to `config.apiUrl` from
`Constants/env.ts` and to the Firebase token adapter. Everything is
dependency-injected, which is what the tests in `scripts/test-api.mjs`
use with a mock transport.

```ts
import { api } from "../api";

const beer = await api.get<BeerResponse>(`/api/beers/${id}`, {
  query: { includeBrewery: true },
  schema: beerSchema, // runtime validation (Zod)
  signal, // caller cancellation (Query passes its own)
});
```

Behavior guarantees:

- **Auth.** Authenticated requests (the default) fetch a Firebase ID
  token through the adapter in `api/auth.ts`. If there is no token, the
  request fails with an `authentication` error BEFORE any network call.
  `Bearer undefined` — a real V1 bug, produced by `"Bearer " + token`
  when `auth.currentUser` was null — is impossible by construction.
- **401 handling.** On an HTTP 401 the client force-refreshes the token
  ONCE and retries the request ONCE, only for idempotent methods
  (GET/HEAD) or requests that opt in with `retryOnAuthRefresh: true`
  (reserved for server operations that are idempotent in effect, like
  the userbeers upsert). If the refresh fails or returns the same token,
  the original 401 surfaces. There are no retry loops.
- **Status validation.** Every response status is checked and mapped
  onto the error taxonomy below — including the backend's
  application-level errors: a body of `{ Error: "..." }` is a failure
  both with an error status AND inside an HTTP 200.
- **Timeouts and cancellation.** Default timeout 15s per request
  (override with `timeoutMs`); caller AbortSignals are honored and
  distinguished from timeouts (`cancelled` vs `timeout` errors). The
  timeout and the caller's signal stay armed until the response body
  has been fully read, not just until `fetch()` returns headers, so a
  body that stalls mid-download still maps to `timeout` (or
  `cancelled` when the caller aborts during the read) instead of
  hanging forever. Timer and listener cleanup happens once per attempt,
  after the body is consumed or the attempt fails; each 401-retry
  attempt gets its own full window.
- **No logging, no leaks.** The client never logs. `ApiError` carries
  only the kind, the HTTP status, and the server's own short error
  message — never tokens, headers, request bodies, or payloads.

### Error taxonomy (`api/errors.ts`)

| Kind             | Meaning                                                              | Query auto-retry?         |
| ---------------- | -------------------------------------------------------------------- | ------------------------- |
| `network`        | Transport failure (offline, DNS, TLS)                                | Yes (max 2)               |
| `timeout`        | Exceeded the request timeout                                         | Yes                       |
| `cancelled`      | Caller/Query aborted the request                                     | No                        |
| `authentication` | No token, token retrieval failed, or HTTP 401                        | No                        |
| `authorization`  | HTTP 403 (e.g. a private account)                                    | No                        |
| `notFound`       | HTTP 404                                                             | No                        |
| `validation`     | HTTP 400/422, unparseable JSON, or a response failing its Zod schema | No                        |
| `rateLimit`      | HTTP 429 (`retryAfterMs` set from Retry-After)                       | Yes, honoring Retry-After |
| `server`         | HTTP 5xx                                                             | Yes                       |
| `application`    | `{ Error }` body inside an HTTP 200                                  | No                        |
| `unexpected`     | Any other non-2xx status                                             | No                        |

The server sends errors as `{ Error: "..." }` from route handlers and
`{ message: "..." }` from the auth middleware; the client reads both.

### Client metadata headers — pending agreement

The plan is for the app to report its version with requests (adoption
measurement now, the P0.3a version gate later), but **no header name has
been agreed with the backend, and the server currently reads none**.
`api/metadata.ts` collects version/build/platform from
`expo-application` and the client accepts an injectable header provider,
but the provider currently sends nothing. When the backend agrees a
name, sending it is a one-line change in `api/metadata.ts` — do not
invent a header name anywhere else.

## TanStack Query setup (`api/queryClient.ts`, `api/QueryProvider.tsx`)

- One `QueryClient`, created by `createQueryClient()`, provided at the
  app root by `QueryProvider` (mounted in `App.tsx`). The cache is
  **memory-only — never persisted to device storage**.
- Defaults: `staleTime` 60s, `gcTime` 10 minutes, query retries per the
  table above (exponential backoff from 1s, capped at 30s; Retry-After
  wins on 429s), **mutation retries: 0** (mutations are not assumed
  idempotent; the client's 401-refresh retry is the only bounded retry).
- Lifecycle (`api/lifecycle.ts`, per the official TanStack Query React
  Native guide): `focusManager` is driven by AppState (stale queries
  refetch on return to foreground; nothing refetches while backgrounded),
  and `onlineManager` by `expo-network` (queries pause offline, stale
  ones refetch on reconnect). No polling anywhere. Subscriptions are
  removed when the provider unmounts.

### Query keys (`features/beers/keys.ts`)

Keys come only from the factories — never hand-assembled — so prefix
invalidation stays predictable:

- Catalog data is global: `beerKeys.detail(id)` → `["beers","detail",id]`,
  `collectionKeys.*` likewise.
- User data is scoped by Firebase UID: `userKeys.userBeer(uid, beerId)` →
  `["user", uid, "userBeers", beerId]`, with `userKeys.root(uid)` as the
  prefix covering everything derived from that user's state (tried/liked
  lists, counts, badges).

### Cache isolation (`api/cacheIsolation.ts`)

User-specific hooks take their UID from `useAuthUid()` (`api/auth.ts`)
and are `enabled` only when signed in. On sign-out or account switch,
the provider's auth listener cancels all in-flight queries and clears
the entire cache: a previous user's data — including a late response
from their session, which is aborted through the client's signal
plumbing — can never surface for the next user. Session state itself
stays in Firebase Auth + AuthContext; only the server-state cache is
managed here. (Full auth remediation is P0.4.)

### Adding a query or mutation

1. Add the endpoint function to `features/<domain>/api.ts` via
   `createBeersApi`-style factory: path + method + Zod schema from
   `api/schemas/`, built on the injected client. Preserve the current
   backend contract exactly (paths, parameters, body shape); document
   discrepancies instead of silently "fixing" them here.
2. Add keys to the domain's `keys.ts` factory.
3. Add the hook to `features/<domain>/hooks.ts` (`useQuery` with the
   factory key and the Query `signal`; `enabled: uid !== null` for
   user-specific data). Put mutation cache logic in
   `features/<domain>/mutations.ts` so it stays headlessly testable.
4. Optimistic updates: only the current user's own rows, only when
   trivially reversible, always with rollback on error. **Badges,
   stamps, completion, counts, and lists are server-authoritative** —
   invalidate and refetch them; never fabricate them optimistically.
5. Extend `scripts/test-api.mjs` when the new behavior is testable
   headlessly.

### Representative implementation (this PR)

`features/beers/` demonstrates the full pattern against live contracts:

- `useBeer(beerId)` — GET `/api/beers/:id` with brewery+style, schema
  validated, 5-minute stale time. Consumed by `features/catalog/BeerScreen.tsx`.
- `useUserBeer(beerId)` — GET `/api/userbeer/:beer_id`; the backend's
  404 ("not tried yet") is mapped to `null` at the domain layer.
- `useSetUserBeer(beerId)` — POST `/api/userbeers/` (the Tried/Liked upsert).
  Optimistic only for flipping `liked` on an existing cached row;
  creation is not optimistic (there is no row to show until the server
  answers); the server row replaces the cache on success; on settle,
  all user-scoped caches and collection keys are invalidated.
- `useRemoveUserBeer(beerId)` — DELETE `/api/userbeers/:beer_id` (un-try),
  with an optimistic clear of the user's own row and rollback on error.
- `features/catalog/BeerScreen.tsx` keeps back navigation available during loading
  and recovery. Detail Retry reloads the catalog read; Retry status reloads
  tried and liked status. Only a successful status read, including a confirmed
  empty result, enables writes. While a write is pending, the original screen
  keeps the last confirmed status and additional submissions are blocked,
  including when the same beer is reopened. Failed saves
  and removals report the affected action. The Tried confirmation appears
  after the server confirms a new Tried save.

## Endpoint inventory (audited in P0.3; updated for the redesign slice)

Every call the app makes today. All endpoints require a Firebase Bearer
token except the root connectivity check and `/userexists/`. "Legacy"
means the call still goes through `api/legacyRequests.ts` or an inline
`fetch` in a screen or feature hook; "Client" means it runs on the new layer.

Collection reads validate the fields used by the screens with loose Zod
schemas. The collection beers endpoint returns membership rows containing
`beer_id`; CollectionScreen joins those IDs against one cached read of the
basic beer catalog instead of requesting each beer detail separately. Opening
a row still loads its typed beer detail. Discover’s Collections entry opens
the complete available catalog, including completed collections. Selecting
one opens its full beer membership and the matching server-computed progress
row from `/api/userbadges/`. Passport combines the available catalog with that
same progress response: `earned: true` is completed, a non-earned returned row
is in progress, and a missing row is not started only after both reads succeed.
The client never computes progress or awards badges. A failed badge read is an
error state, not “not started.”

After a confirmed Mark tried save, Beer detail matches the beer’s membership
links against a fresh read of the same Passport badge query. The confirmation
uses a verified originating collection first, then a verified new badge, then
the in-progress collection closest to completion. Collection ID breaks ties.
Newly earned copy requires a successful pre-save badge snapshot. The endpoint
provides a progress ratio, so the confirmation displays a percentage. Progress
read failures leave the save confirmation visible.

| Method & path                                            | Used by                                                               | Returns                                                  | Layer                                   |
| -------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------- |
| GET `/api/beers/:id?includeBrewery&includeStyle`         | BeerScreen                                                            | Beer row + brewery/style                                 | **Client**                              |
| GET `/api/userbeer/:beer_id`                             | BeerScreen                                                            | UserBeer row (404 if none)                               | **Client**                              |
| POST `/api/userbeers/` `{beer_id, liked, collection_id}` | BeerScreen (Try/Like)                                                 | UserBeer row (upsert)                                    | **Client**                              |
| DELETE `/api/userbeers/:beer_id`                         | BeerScreen (un-try)                                                   | Deleted row                                              | **Client**                              |
| GET `/api/beers/basic`                                   | CollectionScreen; Requests.fetchAllBeers                              | BasicBeer[]                                              | **Client** + Legacy                     |
| GET `/api/beers/newest`                                  | Requests.fetchNewestBeer                                              | `{ lastMod }`                                            | Legacy                                  |
| POST `/api/beers/cat` `{cat}`                            | CategoryController                                                    | Beer[]                                                   | Legacy                                  |
| GET `/api/beers/:id/collections/`                        | BeerScreen                                                            | CollectionBeer[]                                         | **Client**                              |
| GET `/api/collections`                                   | Discover catalog, Passport collection sections                        | Every available Collection[]                             | **Client**                              |
| GET `/api/collections/:id`                               | CollectionScreen                                                      | Collection                                               | **Client**                              |
| GET `/api/collections/:id/beers`                         | CollectionScreen                                                      | All CollectionBeer[] membership rows                     | **Client**                              |
| GET `/api/collectionbeer/:collection_id/:beer_id`        | Requests.fetchCollectionBeer                                          | CollectionBeer                                           | Legacy                                  |
| GET `/api/breweries/basic`                               | Requests.fetchAllBreweries                                            | BasicBrewery[]                                           | Legacy                                  |
| GET `/api/breweries/popular`                             | Requests.fetchMostPopularBreweries                                    | BasicBrewery[]                                           | Legacy                                  |
| GET `/api/breweries/:id`                                 | BreweryScreen                                                         | Brewery                                                  | Legacy                                  |
| GET `/api/breweries/:id/beers`                           | BreweryScreen                                                         | Beer[]                                                   | Legacy                                  |
| GET `/api/categories`                                    | SearchScreen                                                          | Category[]                                               | Legacy                                  |
| GET `/api/categories/:id`                                | CategoryScreen                                                        | Category                                                 | Legacy                                  |
| GET `/api/categories/:id/beers`                          | CategoryScreen                                                        | Beer[]                                                   | Legacy                                  |
| GET `/api/userbeers/:id`                                 | (list variant; see discrepancies)                                     | UserBeer[]                                               | Legacy                                  |
| GET `/api/userbeers/count`                               | HomeScreen                                                            | `{ likedBeersCount, triedBeersCount }`                   | **Client**                              |
| GET `/api/triedbeers/:userId`                            | Passport, OtherUserScreen                                             | User beer rows with nested beer                          | **Client**                              |
| GET `/api/likedbeers/:userId`                            | Passport, OtherUserScreen                                             | Liked user beer rows with nested beer                    | **Client**                              |
| GET `/api/userbadges/:userId`, GET `/api/userbadges/`    | Passport badges/collection states, collection detail, OtherUserScreen | Server-computed progress rows plus durable earned badges | **Client**                              |
| GET `/api/userbadges/completedcount`                     | HomeScreen                                                            | `{ badgeCount }`                                         | **Client**                              |
| POST `/api/notification-token` `{pushToken}`             | HomeScreen                                                            | `{ message }`                                            | **Client**                              |
| GET `/api/v1/discovery/search?q=&page=&page_size=`       | SearchScreen                                                          | Ranked results + pagination                              | **Client**                              |
| GET `/api/v1/discovery/browse`                           | SearchScreen                                                          | Named browse shelves                                     | **Client**                              |
| GET `/api/users`                                         | Requests.fetchAllUsers                                                | User[]                                                   | Legacy                                  |
| GET `/api/users/:id`                                     | OtherUserScreen                                                       | `{ user_name }`                                          | Legacy                                  |
| GET `/api/userbyname/:userName`                          | OtherUserScreen                                                       | `{ id, user_name, private }`                             | Legacy                                  |
| GET `/api/userbyuid`                                     | HomeScreen.getUser (screen data); AuthContext profile load            | User (current)                                           | Legacy (screen); Client (profile, P0.4) |
| POST `/api/users/`                                       | CreateNewAccount                                                      | Created user                                             | Legacy                                  |
| PATCH `/api/users/email` `{email}`                       | Requests.updateEmailInDB                                              | User                                                     | Legacy                                  |
| DELETE `/api/users/`                                     | auth/deletionClient (via typed client)                                | Deleted user row                                         | Client (P0.4)                           |
| GET `/api/friends/`                                      | Requests.fetchFriends                                                 | Friend[]                                                 | Legacy                                  |
| GET `/api/friends/:user2`                                | OtherUserScreen                                                       | Friend status                                            | Legacy                                  |
| POST `/api/friends/:user2`                               | Requests.addFriend                                                    | Pair row, or 202 + request row for private targets       | Legacy                                  |
| DELETE `/api/friends/:user2`                             | Requests.removeFriend                                                 | —                                                        | Legacy                                  |
| GET `/api/notifications`                                 | NotificationsScreen                                                   | Notification[]                                           | Client                                  |
| GET `/api/notifications/unviewed`                        | useUnreadNotifications                                                | `{ unViewedCount, unViewedIds }`                         | Client                                  |
| POST `/api/notifications/view` `{ notificationIds }`     | useMarkUpdatesViewed                                                  | `{ message }`                                            | Client                                  |
| POST `/api/notification-token`                           | HomeScreen                                                            | —                                                        | Legacy                                  |
| POST `/userexists/` `{email, user_name}`                 | AuthContext.checkUserExists                                           | `{ exists, type }`                                       | Legacy (P0.4)                           |
| GET `/`                                                  | Requests.checkServerConnected                                         | Connectivity probe (no auth)                             | Legacy                                  |

## Contract discrepancies found in the audit

Documented, not silently changed. The new layer handles D1–D4; the rest
are preserved legacy behavior until their owning work package fixes them.

- **D1 — Wrong "not found" signal in legacy code.** Legacy read
  functions check HTTP 204 for missing beers/user-beers/collections,
  but the server returns **404 with `{ Error: "..." }`**. Legacy code
  then parsed the error body and returned it cast as the entity — an
  `{ Error }` object could be rendered as a Beer. The client maps 404
  to a `notFound` error; `getUserBeer` maps it to `null` (not tried).
- **D2 — Two error body conventions.** Route handlers send
  `{ Error: string }`; the auth middleware sends `{ message: string }`
  (401/403/500). The client reads both.
- **D3 — Application errors inside HTTP 200.** The backend's
  `{ Error }` convention appears without an error status on some paths;
  the client treats any 2xx `{ Error }` body as an `application` error
  rather than data.
- **D4 — `upc` type drift.** `types/models.ts` declares `upc: number`;
  the current database schema stores it as a string (hub decision 002,
  fix F-2). The beer schema accepts both.
- **D5 — The server ignores `collection_id`.** The legacy Try/Like
  request sent `collection_id`, but the current `POST /api/userbeers/` route's upsert
  takes only `beer_id` + `liked`. If per-collection attribution is
  expected, that is a backend change; the frontend still accepts the
  optional field for compatibility. Beer detail omits it and uses the
  originating collection only as a presentation preference.
- **Collections and Passport status source.** The Prisma model stores
  `collections`, `collection_beers`, and durable `user_badges` rows with
  `earned`, `progress`, and `earned_at`. The server computes live per-user
  progress from logged beers and current collection membership, returning
  started and earned collections; it does not return zero-progress rows for
  every available collection. Passport gets “not started” by comparing the
  complete available catalog with a successful badge response. No Prisma field
  migration is required for the current product definition.
- **D6 — Friend requests on private accounts are invisible in V1.**
  Since the server-side privacy work, `POST /api/friends/:user2` can
  return **202 with a follow-request row** instead of creating the pair.
  The client checks the HTTP status and exposes this result as pending; it
  does not mark the relationship accepted or request protected profile
  sections. `GET /api/friends/:user2` returns confirmed friendships only, and
  there is no authenticated outgoing-pending-request read. The only request
  read is `GET /api/friends/requests`, which lists incoming requests for the
  target account. A private target's empty friendship response therefore
  cannot distinguish no request from an outgoing pending request. The client
  keeps request/cancel outcomes in UID-scoped memory query state across
  navigation, but that state is intentionally not persisted to device storage.
  After an app restart, a private profile's request status is unknown again;
  the user can repeat the idempotent POST to confirm or create a request.
  `DELETE /api/friends/:user2` removes a confirmed pair or cancels the caller's
  pending outgoing request, with its existing response unchanged.
- **D7 — Overlapping read endpoints.** `/api/userbeers/:id` (list),
  `/api/triedbeers/:id`, and `/api/likedbeers/:id` overlap; the frontend
  uses all three in different places. No contract change proposed here.
- **D8 — `/userexists/` lives outside `/api`.** Every other endpoint is
  under `/api`; the account-existence check is not. It works (the server
  mounts it there) but is an inconsistency to align in P0.4.
- **D9 — Account deletion does not verify success (resolved in P0.4).**
  Legacy `Requests.deleteAccount` deleted the database user without
  checking the response status, then deleted the Firebase user
  regardless of the API result. P0.4 replaced it with the verified,
  ordered orchestration in `auth/deletion.ts` (backend result checked
  — 200 + the deleted row's `uid` — before the identity is touched);
  the legacy function is removed. See
  `docs/auth-and-account-deletion.md`, including the one contract gap
  that remains: the backend step is not idempotent, so after a
  completed backend deletion whose client stage marker was never
  persisted (or was lost), a restart cannot distinguish "already
  deleted" from a genuine authorization failure — both are the
  middleware 401. The client handles that case explicitly (the
  `backendAmbiguous` state: the identity is not deleted on the
  unverified backend state) but cannot resolve it alone. **Required
  backend work (not yet built):** an idempotency key on
  `DELETE /api/users/` so a repeat call for an already-deleted row
  returns a verifiable success, or a deletion-status read endpoint
  the client can check before attempting the destructive call.
- **D10 — No version metadata contract yet.** See "Client metadata
  headers" above.
- **D11 — Legacy error handling is inconsistent.** In `Requests.ts`,
  some functions throw raw failures (no try/catch at all) while others
  catch, `console.log`, and return `undefined`;
  `updateEmailInDB` even throws inside its own try and swallows the
  throw in its catch, so callers cannot distinguish failure from
  success. The client layer's typed errors replace this pattern as
  endpoints migrate.
- **D13 — User-by-ID omits profile privacy.** `GET /api/users/:id` returns
  only `user_name` on release/2.0. The authenticated
  `GET /api/userbyname/:userName` returns `id`, `user_name`, and `private`.
  OtherUserScreen resolves the ID through the existing username endpoint
  before deriving relationship state or requesting protected profile sections.
- **D12 — `GET /api/userbyuid` could not answer "no profile yet"
  (resolved in the P0.9 review, server-side).** The handler has a 404
  for a missing row, but the auth middleware rejected a verified
  identity with no row with 401 before the handler ran, so "profile
  missing" and "token invalid" were indistinguishable to the client.
  The server now passes a verified-but-rowless identity through for
  this self-profile read only (all other routes unchanged), making
  the contract three-valued: `200` + row (exists), `404` (verified,
  no row for the token's own UID), `401` (token unverifiable). The
  read remains bound to the token's UID and takes no UID input. The
  profile loader's `missing` state and the provisioning read-back
  disambiguation rely on this; see
  `docs/auth-and-account-deletion.md` and the server repo's
  `docs/profile-existence-contract.md`.

## Remaining legacy migration

Everything marked "Legacy" in the inventory still runs on
`api/legacyRequests.ts` or inline `fetch`. Suggested order (each is a small
follow-up PR on this layer, not a rewrite):

1. YourBeers / YourBadges controllers (tried/liked lists, badges) —
   natural Query consumers, invalidated by the tried mutation already.
2. HomeScreen profile is on the AuthContext typed profile loader.
   Counts and push-token registration now use the typed home API; push
   token permission/registration lifecycle remains a follow-up.
3. Legacy catalog lists used outside Discover (beers/basic, categories,
   breweries, toplikedbeers) — mostly staleTime-friendly queries.
4. Collections screens (collection detail + beers).
5. Notifications (list, unviewed, view).
6. Friends and user search (must handle D6's 202 state).
7. Account creation, email update, and `/userexists/` — still legacy.
   Account deletion moved to the client with P0.4 (see D9).

## V2 discovery search and browse

The app's Discover screen uses the server-side V2 catalog endpoints
already present on the mobile integration line:

- `GET /api/v1/discovery/search?q=&page=1&page_size=20` accepts optional
  `category_id`, `style_id`, and `brewery_id` filters. Search matches
  beer, brewery, and style names; the server ranks results and returns
  stable page metadata (`results`, `pagination.page`,
  `page_size`, `total_results`, `total_pages`).
- `GET /api/v1/discovery/browse` returns named shelves for popular
  breweries, styles to explore, categories, and newest additions.

Both are authenticated and live in `features/search/discoveryApi.ts`,
with runtime response schemas in `api/schemas/discovery.ts` and
cancellable TanStack Query hooks in `features/search/discoveryHooks.ts`.
The search query is debounced and paginated; the client no longer downloads
the full beer and brewery catalogs to perform Discover matching locally.
Search analytics records only that search began; it never sends query text.

Catalog image URLs may be null or a storage key while image hosting is
being reconciled. The UI displays remote imagery only when the value is an
HTTP(S) URL and otherwise uses the initials treatment. The backend only
selects catalog images marked approved; original category illustrations
remain a separate design task.

## Tests

`npm run test:api` (scripts/test-api.mjs) compiles the data-layer
modules standalone and runs 38 headless scenarios against a mock
transport: success, status mapping (401/403/404/400/429/5xx), the
200-with-`{ Error }` case, missing token (transport never called),
401 refresh success/failure, non-idempotent 401 not retried, malformed
JSON, schema failure, network/timeout/cancellation (including a body
that stalls after headers, for both the timeout and the caller-abort
cases), Retry-After
parsing, retry-policy bounds, query caching and invalidation,
offline retry bounds and recovery, optimistic rollback (set + remove),
server-row storage on success, derived-cache invalidation, cache
isolation on account switch, and the late-response-from-a-previous-
session case. The lifecycle wiring (`api/lifecycle.ts`) imports React
Native and is verified by typecheck and the provider's construction,
not headlessly.

### Social notification navigation

The current `GET /api/notifications` returns notification rows with
`id`, `user_id`, `type`, and `message` plus timestamps and viewed state.
The row ID identifies the notification and `user_id` identifies its recipient.
Neither identifies the actor. The client keeps the Friends fallback for
`NEW_FRIEND` notifications and never extracts IDs from message text.
Incoming requests from `GET /api/friends/requests` include the requester
projection and its ID, so their profile links navigate directly.

### Username editing

The current server `src/Routes/users.ts` supports creating a profile with
`POST /api/users`, changing email with `PATCH /api/users/email`, and changing
privacy with `PUT /api/users/me/privacy`. It exposes no authenticated username
update route. The app therefore shows the current username read-only and
does not submit or claim a save. D3i can enable editing after an approved
caller-scoped update contract provides validation, uniqueness enforcement
and a confirmed response. Refresh the signed-in profile after a confirmed
write, preserving the Firebase session.
