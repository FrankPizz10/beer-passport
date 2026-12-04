# Deep links (P0.5)

One typed pipeline owns every inbound link. Before P0.5 the app had two
disagreeing systems: a React Navigation `linking` config in App.tsx
(path form, `beers/:id`) and `Controllers/DeepLinkContext.tsx` (query
form, `?id=`, Beer only, signed-out links silently dropped). Both are
gone. `NavigationContainer` receives **no** `linking` prop; all links
flow through `deepLinks/`:

| File | Role |
| --- | --- |
| `deepLinks/routes.ts` | Canonical route table, ID validation, canonical URL builder. Pure. |
| `deepLinks/parse.ts` | Hand-rolled URL parser: URL -> validated destination or typed rejection. Pure. |
| `deepLinks/coordinator.ts` | Stateful delivery: dedupe, holding, resume, rejection outcomes. Pure, dependency-injected; the app-wide instance lives here. |
| `deepLinks/intake.ts` | Thin expo-linking adapter: `getInitialURL` + `url` event listener -> coordinator. The only place inbound URLs are read. |
| `deepLinks/DeepLinkProvider.tsx` | `DeepLinkIntake` (mounted above the version gate in App.tsx) and `DeepLinkProvider` (navigation sink, gate/session access reporting, invalid-link notice). |

Tests: `npm run test:links` (parsing, aliases, dedupe, hold/resume,
rejections, and the association configuration via real `expo config`).

## Canonical formats

Canonical links are https on the project domain, ID in the path:

| Destination | Canonical URL | Screen / params |
| --- | --- | --- |
| Beer | `https://web.beer-passport.com/beers/<id>` | `Beer { beer_id }` |
| Collection | `https://web.beer-passport.com/collections/<id>` | `Collection { collection_id }` |
| Brewery | `https://web.beer-passport.com/breweries/<id>` | `Brewery { brewery_id }` |
| Category | `https://web.beer-passport.com/categories/<id>` | `Category { cat_id }` |
| User profile | `https://web.beer-passport.com/users/<id>` | `FriendProfile { friend_id }` |
| Home (default) | `https://web.beer-passport.com/` | `BottomTabNavigator` |

The custom scheme mirrors every form with `beerpassport://` in place
of `https://web.beer-passport.com` (e.g. `beerpassport://beers/3784`).

## Supported aliases (legacy shapes that keep working)

All of these resolve to the same canonical destination and dedupe
against each other:

- Query-ID form (the shape BeerScreen shares today and the old
  DeepLinkContext parsed): `/beers?id=<id>`, and the singular segment
  `/beer?id=<id>`; same pattern for every route (`collection`,
  `brewery`, `category`, `user` singular segments also accepted in
  path form).
- Triple-slash scheme form from `Linking.createURL`:
  `beerpassport:///beer?id=<id>`.
- Path + query with the SAME id (`/beers/3784?id=3784`).
- A trailing slash (`/beers/3784/`), unknown extra query parameters
  (e.g. `utm_source`), and leading zeros in the ID (`/beers/007`).

Deliberately NOT supported:

- Plain `http://` links (rejected, `unsupported-scheme`): the domain
  is HTTPS-only and downgrading is never legitimate.
- Any other host, including lookalikes such as
  `web.beer-passport.com.evil.example.com`, userinfo
  (`user@web.beer-passport.com`), and explicit ports
  (`unsupported-host`).
- Path + query with DIFFERENT ids, or a repeated `?id=` parameter
  (`invalid-id`): ambiguous links are never guessed at.
- Extra path segments (`/beers/1/extra`, `unknown-route`) and
  uppercase route segments (`/BEERS/1`): paths are case-sensitive.
- Firebase Dynamic Links: the service shut down in August 2025; no
  such links are generated or accepted.

## Validation rules

Envelope: the scheme must be `beerpassport` or `https`; https URLs
must name exactly `web.beer-passport.com`. URLs over 2048 characters,
containing control characters or backslashes, or with malformed
percent escapes are rejected.

Path segments are percent-decoded once and re-checked: a segment
decoding to `.`, `..`, or anything containing a path separator is
rejected as `unsafe-payload`, never normalized into another route.

Entity IDs (all routes): ASCII digits only (no sign, decimal,
exponent, hex, or spaces), at most 10 digits, value between 1 and
2147483647. Violations are `invalid-id`; a route with no ID at all is
`missing-id`.

Rejection reasons: `empty`, `malformed-url`, `unsupported-scheme`,
`unsupported-host`, `unknown-route`, `missing-id`, `invalid-id`,
`unsafe-payload`. A rejected link NEVER navigates, not even partially.
The user gets a dismissible notice ("That link could not be opened");
when the app is fully usable the provider also lands them on the
default route. When signed out or gate-blocked, the notice alone is
the outcome (no reset into a stack they cannot see), and a rejection
recorded while the provider was unmounted is delivered on remount.

## Delivery semantics

- Cold start (`getInitialURL`) and warm delivery (event listener) go
  through the same coordinator entry point and behave identically.
- Dedupe: deliveries are keyed by canonical destination
  (`<Screen>:<id>`), stamped with a 10-second window. The same tap
  delivered by both the initial-URL read and the listener — or as two
  different aliases — navigates exactly once. A repeat after the
  window is a new tap and navigates again.
- Holding: a validated link that arrives while access is incomplete
  is held in a single pending slot (the latest valid link wins):
  - **Signed out / session initializing:** held, resumed exactly
    once when the session becomes `signedIn`. Never navigates into
    the signed-in stack early; a later sign-in does not re-resume a
    consumed link.
  - **Version gate checking or blocked:** intake lives above the
    gate, so the link is captured; the provider (and its navigation
    sink) is unmounted while blocked, so nothing can navigate. When
    the gate allows access (update installed, recheck passes) and
    the provider remounts, the link resumes exactly once. While the
    optional update prompt shows, the gate reports "allowed" and
    links work normally, before or after dismissal.
  - **Navigation not mounted yet:** held until the provider marks
    navigation ready.
- Access is coordinated only through public surfaces: the gate's
  render state via `useVersionGateRender()` (versionGate context,
  added in P0.5) and the P0.4 `session` status from AuthContext. The
  pipeline never reads gate or auth internals, and auth semantics are
  unchanged.

## Native association configuration

In `app.json` (identity unchanged: iOS `com.beerpassport`, Android
`com.frank_pizz10.beerpassport`, scheme `beerpassport`, EAS project
`451c62c3-bd28-4fc1-8724-1571c640478c`):

- iOS: `ios.associatedDomains: ["applinks:web.beer-passport.com"]`
  (present since V1; verified in `expo config` output).
- Android (new in P0.5): one `VIEW` intent filter with
  `autoVerify: true`, `BROWSABLE` + `DEFAULT` categories, and https
  data entries for host `web.beer-passport.com` with path prefixes
  `/beers`, `/collections`, `/breweries`, `/categories`, `/users`.

`npm run test:links` asserts both, plus the unchanged identity,
against real `expo config` output.

## Association files the website must serve

The app side is only half of Universal/App Links; the domain must
serve two files as raw JSON over HTTPS with no redirects. Canonical
contents live in `docs/deep-link-association/`:

- `https://web.beer-passport.com/.well-known/apple-app-site-association`
  <- `docs/deep-link-association/apple-app-site-association`
  (appID `29QUQCCQ87.com.beerpassport` — Team ID `29QUQCCQ87`, taken
  from the file the site already serves; paths extended from
  `/beers/*` to all five app routes).
- `https://web.beer-passport.com/.well-known/assetlinks.json`
  <- `docs/deep-link-association/assetlinks.json`
  (package `com.frank_pizz10.beerpassport`; the SHA-256 fingerprint is
  a marked placeholder — it must be the **Play App Signing**
  certificate fingerprint from Play Console, not a local keystore).

### Live hosting status (verified 2026-12-04, read-only)

- `/.well-known/apple-app-site-association`: HTTP 200, no redirect,
  `content-type: text/plain; charset=UTF-8`, body parses as JSON with
  appID `29QUQCCQ87.com.beerpassport` and paths `["/beers/*"]`.
  Substantially valid already; two gaps: the content type should be
  `application/json`, and the paths cover only `/beers/*`, so iOS
  will not claim the other four routes until the file is updated to
  the canonical contents above.
- `/.well-known/assetlinks.json`: HTTP 200 but the body is the web
  app's `index.html` (SPA fallback, `text/html`) — effectively
  absent. Android App Links cannot verify until the real JSON file
  is served at this path.
- `/apple-app-site-association` (no `.well-known`): returns the SPA
  HTML page. Not a path either platform reads; no action needed.

## Verification checklist (owner / website owner)

1. Serve both files from `docs/deep-link-association/` at the
   well-known URLs above, as raw JSON, `application/json`, no
   redirects. Fill in the Play App Signing SHA-256 fingerprint in
   `assetlinks.json` first (Play Console > Release > Setup > App
   signing). Confirm with:
   `curl -sI https://web.beer-passport.com/.well-known/apple-app-site-association`
   and `curl -s https://web.beer-passport.com/.well-known/assetlinks.json`
2. Rebuild the dev client (`eas build --profile development` or
   `npx expo run:ios` / `run:android` on a Mac) so the new Android
   intent filter and entitlements are in the binary.
3. iOS device checks: tap a shared beer link from Messages (must open
   the app at the beer, not Safari); repeat signed-out (sign in, land
   on the beer); repeat on a below-minimum build if available (update,
   then land on the beer).
4. Android device checks: `adb shell am start -a android.intent.action.VIEW -d "https://web.beer-passport.com/beers/3784"`;
   verify the app opens without a chooser once assetlinks verifies
   (`adb shell pm get-app-links com.frank_pizz10.beerpassport`).
5. Store-signed link check (after a store build exists): links must
   be re-verified against the store-signed binary, whose signing
   identity is what both association files describe.
