# Deep links (P0.5)

One typed pipeline owns every inbound link. Before P0.5 the app had two
disagreeing systems: a React Navigation `linking` config in App.tsx
(path form, `beers/:id`) and `Controllers/DeepLinkContext.tsx` (query
form, `?id=`, Beer only, signed-out links silently dropped). Both are
gone. `NavigationContainer` receives **no** `linking` prop; all links
flow through `deepLinks/`:

| File                             | Role                                                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deepLinks/routes.ts`            | Canonical route table, ID validation, canonical URL builder. Pure.                                                                                         |
| `deepLinks/parse.ts`             | Hand-rolled URL parser: URL -> validated destination or typed rejection. Pure.                                                                             |
| `deepLinks/coordinator.ts`       | Stateful delivery: dedupe, holding, resume, rejection outcomes. Pure, dependency-injected; the app-wide instance lives here.                               |
| `deepLinks/intake.ts`            | Thin expo-linking adapter: `getInitialURL` + `url` event listener -> coordinator. The only place inbound URLs are read.                                    |
| `deepLinks/DeepLinkProvider.tsx` | `DeepLinkIntake` (mounted above the version gate in App.tsx) and `DeepLinkProvider` (navigation sink, gate/session access reporting, invalid-link notice). |

Tests: `npm run test:links` (parsing, aliases, dedupe, hold/resume,
rejections, and the association configuration via real `expo config`).

## Canonical formats

Canonical links are https on the project domain, ID in the path:

| Destination    | Canonical URL                                    | Screen / params                |
| -------------- | ------------------------------------------------ | ------------------------------ |
| Beer           | `https://web.beer-passport.com/beers/<id>`       | `Beer { beer_id }`             |
| Collection     | `https://web.beer-passport.com/collections/<id>` | `Collection { collection_id }` |
| Brewery        | `https://web.beer-passport.com/breweries/<id>`   | `Brewery { brewery_id }`       |
| Category       | `https://web.beer-passport.com/categories/<id>`  | `Category { cat_id }`          |
| User profile   | `https://web.beer-passport.com/users/<id>`       | `FriendProfile { friend_id }`  |
| Home (default) | `https://web.beer-passport.com/`                 | `BottomTabNavigator`           |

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
exponent, hex, or spaces), at most 10 digits, value between 1 and 2147483647. Violations are `invalid-id`; a route with no ID at all is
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
    once after the session becomes `signedIn` and the authenticated shell
    mounts. Never navigates into
    the signed-in stack early; a later sign-in does not re-resume a
    consumed link.
  - **Version gate checking or blocked:** intake lives above the
    gate, so the link is captured; the provider (and its navigation
    sink) is unmounted while blocked, so nothing can navigate. When
    the gate allows access (update installed, recheck passes) and
    the provider remounts, the link resumes exactly once. While the
    optional update prompt shows, the gate reports "allowed" and
    links work normally, before or after dismissal.
  - **Authenticated shell not mounted yet:** held until the tab shell marks
    navigation ready. This includes profile completion after Firebase sign-in.
- Access is coordinated only through public surfaces: the gate's
  render state via `useVersionGateRender()` (versionGate context,
  added in P0.5) and the P0.4 `session` status from AuthContext. The
  pipeline never reads gate or auth internals, and auth semantics are
  unchanged.

The delivery sink routes beer, brewery, category and collection links into
Discover, and user links into Activity. A newly mounted target stack starts
with its tab root below the detail, so Back has a destination. Existing tab
histories remain independent; duplicate intake still uses the same coordinator.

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

## Companion website requirements (hub PR #24)

Hub PR #24 ("docs: add social sign-in and styling system to P0",
merged 2026-12-04) expanded the P0.5 row of
`operations/BeerPassport_P0_Implementation.md`: the website is part
of P0.5 scope, not an afterthought. Its words: the site must "host
raw association files and provide minimum support, privacy, terms,
account-deletion, and share landing pages on the existing site", and
§14.5 adds: "raw, correctly served AASA and Android asset-links
JSON; public privacy, terms, support, and account-deletion
information; and useful beer/collection share landing pages with
app-opening and browser fallbacks... Avoid redirects or HTML
wrappers on association JSON endpoints." The plan's sequencing note
states it plainly: "Link association hosting, public
compliance/support pages, and recoverable account deletion are
cross-repo dependencies, not frontend-only fixes."

The website is `FrankPizz10/beer-passport-web`: a Vite + React SPA
(react-router) deployed to Netlify as `web.beer-passport.com`. Its
only Netlify configuration in-repo is `public/_redirects` with a
single **unforced** catch-all (`/* /index.html 200`), so files that
actually exist in `public/` are served as files and only missing
paths fall through to the SPA. There is no `netlify.toml` and no
`_headers` file. Inspected 2026-12-04.

### (a) Association-file hosting: requirements and status

Requirements: both files served as raw JSON at their
`/.well-known/` paths, `application/json`, no redirect, no HTML
wrapper (see "Association files the website must serve" above for
the canonical contents).

How the site serves them today (repo inspection, 2026-12-04):

- The AASA exists as a real static file,
  `public/.well-known/apple-app-site-association`, with the correct
  appID but only the `/beers/*` path. Because the file exists, the
  unforced catch-all does not swallow it; this is the file behind
  the live status recorded above (valid JSON, `text/plain`).
- The app also carries a React-route fallback: `src/App.tsx` routes
  `/apple-app-site-association` and
  `/.well-known/apple-app-site-association` to a `Rewriter` page
  that renders `src/assets/apple-app-site-association.json` inside
  a `<pre>` (an HTML wrapper, and the stale single-path content).
  This is the "association document served through a React route"
  PR #24 calls out. It only renders if the SPA fallback ever serves
  those paths, but it must not be the mechanism of record.
- `assetlinks.json` does not exist anywhere in the repo, so the
  catch-all serves `index.html` for it (the live status above).

Web-repo changes specified for the companion branch
(`feature/p05-association-files` in `beer-passport-web`):

1. Replace the contents of
   `public/.well-known/apple-app-site-association` with the
   canonical five-path file from `docs/deep-link-association/`.
2. Add `public/.well-known/assetlinks.json` with the canonical
   contents from `docs/deep-link-association/`.
3. Add `public/_headers` setting `Content-Type: application/json`
   for both `/.well-known/` paths (the AASA filename has no `.json`
   extension, so the header rule is what fixes today's
   `text/plain`).
4. Sync `src/assets/apple-app-site-association.json` to the same
   canonical contents so the legacy React-route fallback can never
   serve stale single-path data.
5. No `_redirects` change: the catch-all is unforced, so real files
   win. Never add the force flag (`200!`) to that rule; it would
   swallow the association files into the SPA.

Status: **specified, not yet landed.** As of 2026-12-04 these
changes exist on no web branch; preparing them was blocked during
the P0.5 companion pass and they remain an owner-executed (or
owner-approved) web-repo change. Remaining owner-side items after
the web branch lands:

- Replace the `REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT`
  placeholder in `assetlinks.json` with the real Play App Signing
  certificate SHA-256 (Play Console > Release > Setup > App
  signing). Until then Android App Links cannot verify, no matter
  how correct everything else is. The Apple Team ID is **not** a
  blocker: `29QUQCCQ87` is confirmed by the file the site already
  serves.
- Deploy the web branch on Netlify (owner's action) and re-run the
  `curl` checks in the verification checklist above against the
  live well-known URLs.
- Confirm Netlify serves the `_headers` rules as expected in the
  production deploy context (no plan or config blocker is known;
  this is a verify-after-deploy item, along with CDN cache
  behavior on the well-known paths).

### (b) Tracked website page requirements (PR #24) — not implemented by P0.5

These pages are required by store policy and by the share-link
flow. P0.5 tracks and validates them; it does **not** build them
(beyond the association files above). Status per the 2026-12-04
web-repo inspection (the site has exactly two pages today: the
home/download page and the AASA `Rewriter`):

| Page                          | Purpose in the link / store flow                                                                                                                             | Status                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Privacy policy                | Required by both stores' listings; linked from the store pages and the app.                                                                                  | **Absent** — no route or page in the web repo.                                                                                       |
| Terms of service              | Store listing and account terms surface.                                                                                                                     | **Absent**.                                                                                                                          |
| Support                       | Public support/contact page both stores expect; destination for users who hit a bad or unsupported link in a browser.                                        | **Absent**.                                                                                                                          |
| Account deletion              | Google Play requires a web account-deletion page/URL for apps with account creation; it is also the browser-side companion to the in-app P0.4 deletion flow. | **Absent**.                                                                                                                          |
| Beer share landing page       | Browser fallback when a `/beers/<id>` link is opened without the app: show the beer and offer the app-open/store path instead of a generic page.             | **Partial** — `/beers/*` routes to the generic home/download page (store buttons, no beer content, no per-beer app-open affordance). |
| Collection share landing page | Same fallback role for `/collections/<id>` links.                                                                                                            | **Absent** — no `/collections/*` route exists; the path falls through to the SPA shell.                                              |

### (c) Cross-repo dependency

Mobile PR #51 (this pipeline) is verifiable on its own, but full
Universal Link / App Link verification is a cross-repo dependency:
it requires the `beer-passport-web` companion changes above to be
merged and deployed on Netlify **and** the real Play App Signing
SHA-256 in `assetlinks.json`. Until then, iOS claims only
`/beers/*`, Android App Links do not verify, and on-device link
verification stays blocked regardless of the app build. Wording
for both PR descriptions: "P0.5 app-side deep-link work depends on
the beer-passport-web association-file changes
(feature/p05-association-files) being deployed to
web.beer-passport.com, plus the owner-supplied Play App Signing
SHA-256 fingerprint, before universal-link/App-Link behavior can
be verified on a device."
