# Heritage December 30 design audit

Approved by Frank on December 30, 2026. Source references are the [design audit](https://drive.google.com/drive/folders/169y3j6Cyd45fJad86B_aXbmzViknPe3I), [app icon package](https://drive.google.com/drive/folders/15OxdCNc8Ccuk64EGRdu7zBjKQsNuCSd9), and [campfire splash package](https://drive.google.com/drive/folders/1WvLH_L-EOE8SJza6ZxHMn-sMSkO76-JP).

## Native artwork

The five configured PNGs are exact copies of the approved binaries. Their full SHA-256 values match the [icon manifest](https://drive.google.com/file/d/1GVgdxOxyKR_5e-EjAkNPU0HLOtc_lUkl/view) and [campfire splash manifest](https://drive.google.com/file/d/1bwJ_r01w-0yQkGiiYkMfTSnHAK9KIruF/view).

| Asset                                        | Dimensions       | SHA-256                                                            |
| -------------------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `app-icon/icon-1024.png`                     | 1024 × 1024 RGB  | `43ab608183d70d8544f55c7c17309093da1552843e5ae6b680955994bbebdc8f` |
| `app-icon/adaptive-foreground-1024.png`      | 1024 × 1024 RGBA | `db9b1d2a7a230437509d5af3405ab08e520142084ea35ff7ca1063b06f570a1c` |
| `app-icon/favicon-48.png`                    | 48 × 48 RGB      | `bb16c85a6da2c16e0c1276ed22df9b34e8a38c471d9df072302e91c91792fa18` |
| `splash/splash-campfire-day-1290x2796.png`   | 1290 × 2796 RGB  | `d633a3bbec87ee8f32881111e6d4d1b20ac3b5d4f437d3625788ced3d1caa32e` |
| `splash/splash-campfire-night-1290x2796.png` | 1290 × 2796 RGB  | `2d64c692cd858017fc6eb8482238dbf07fe30acc373e3a174178886e0ebe4218` |

Expo selects the Day splash by default and the Night splash in dark appearance. Both use the requested navy background and contain scaling. The iOS fullscreen image option in the pinned Expo splash plugin generates an aspect-fit launch image covering the screen instead of the default small logo view. The Android native system splash is constrained to the OS-defined icon area. No new native asset was drawn or resampled for this change. The eleven superseded, unused files in the root of `assets/` were removed after checking tracked references.

Static adaptive foreground inspection confirms that every visible mug pixel (alpha greater than 1) fits within the Android 66 dp safe circle, with a maximum radius of 248.2 pixels against the 312.9-pixel safe radius at 1024px. The approved dashed stamp border extends beyond that circle and is subject to launcher masking. Native launcher and cold-start rendering must be confirmed on device; these static checks do not establish device appearance.

## Bundled Heritage continuity

All 59 pre-existing files under `assets/heritage` were checked. There are 58 PNGs forming 29 complete Day/Night pairs and one local shared-states provenance manifest. All 58 newly downloaded approved source PNGs matched the SHA-256 values in their source manifests or the previously recorded manifest values. Each bundled PNG was independently reproduced using its documented `sips` resize and had an identical SHA-256. No mismatches were found.

| Directory       | PNGs | Source and resize verification                                                                                                                                                                                                                                                    |
| --------------- | ---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `home`          |   10 | [UI](https://drive.google.com/file/d/1JZbBBygRhv3JKh6CJs3AK9T4H6AQtF5A/view), [Hero/Visas](https://drive.google.com/file/d/1MbDOP53uo-YeSKGdPA_lLWURddGshcbf/view), [Avatar](https://drive.google.com/file/d/1DT2XUNh0Q8ewOufGk-GN44xGd0GlLbQo/view); 192px icons and 1024px hero |
| `passport`      |    4 | UI and Hero/Visas manifests; 256px plane and 384px stamp                                                                                                                                                                                                                          |
| `discover`      |    8 | [Discover manifest](https://drive.google.com/file/d/1gD0TuFrPUn0BsAmeBuRdaUFFsftj-nc/view); 256px                                                                                                                                                                                 |
| `updates`       |    2 | [Updates manifest](https://drive.google.com/file/d/1NrrevdCDKQ6hw7GdmldogDk289MCC2wx/view); 256px                                                                                                                                                                                 |
| `login`         |    6 | [Login manifest](https://drive.google.com/file/d/1Q8JXS6hX9Eq2KvLu0zHDRQ8Th0n_ZvU_/view); 192px                                                                                                                                                                                   |
| `beer-detail`   |   10 | [Prior approved master and derivative hashes](heritage-d3f.md); 256px                                                                                                                                                                                                             |
| `account`       |   10 | [Account manifest](https://drive.google.com/file/d/1jjvBeWRQo0rj3Pq1J69glG2K8b8XUOsQ/view); 256px                                                                                                                                                                                 |
| `social`        |    2 | [Social manifest](https://drive.google.com/file/d/1t2VzNNZO8XwuRZjaW4KB2kBoGFNzvdXR/view); 256px                                                                                                                                                                                  |
| `shared-states` |    6 | [Shared States manifest](https://drive.google.com/file/d/1SjNwyYFKf8-zx52R4bRWV2-9MVwFNtFn/view); 192px                                                                                                                                                                           |

The Beer Detail manifest's Drive file endpoint returned 404 during this audit. Its ten source images were available in the approved package, and both their source SHA-256 and independently reproduced derivative SHA-256 matched the full hashes recorded in `heritage-d3f.md` during the original manifest verification.

`shared-states/manifest.json` has SHA-256 `de8f7e61384109f235ad37d78f27680a50a70b8ea8c4cef40c4eccdc413987c3`, identical to the audited base `d82a2ac`; its six source hashes matched the approved Drive manifest and all six bundled hashes matched.

Every bundled PNG has transparent pixels. A contact sheet composited on each appearance's background was visually inspected, including AV-10; no added cream backing discs were found. Fraunces SemiBold is bundled in `@expo-google-fonts/fraunces` and loaded at app entry. Its display-family token is used for headings, wordmarks, and catalog names; controls and body typography use the platform sans family.

## Catalog discrepancy

The backend catalog seed `data/beers.csv` identifies Bud Ice as beer ID 4383 and assigns style ID 42, which `data/styles.csv` identifies as American-Style Stout. The beer description identifies it as an Ice Lager. This is a catalog data discrepancy to resolve with the approved assignment process. The frontend must continue using verified product/category artwork or the AV-10 fallback until the catalog association is corrected. No backend or production data was modified.

## Verification

Local lint, formatting, TypeScript, Node scenarios and all 312 Jest tests passed. Expo dependency alignment and doctor passed. Android JavaScript export completed with a local Firebase configuration warning. Native Android verification remains deferred.

The iPhone 18 Pro Max development build completed using the approved icon and splash configuration. The authenticated Home and category verifier passed. Night Beer Detail like and unlike passed on the local Jamie account. An additional navigation flow failed to open Friends from Updates in the simulator despite passing render tests. This interaction needs further native investigation. The separate cold-link parent-stack flow passed in Night appearance.

### PR 114 follow-up

- The Updates button calls `navigate("Friends")` in the same stack that registers Friends. Existing navigation render tests pass. The D3d Maestro flow only asserted the button label; it never tapped it. The flow now taps a stable ID, waits for Friends, and checks the return to Updates. The earlier native failure cannot be classified conclusively without a successful device run.
- Local server source (`Routes/userbeers.ts` and `DBclient/userclient.ts`, `cb9f0de`) upserts a row with `liked: true` when liking an untried beer. Setting `liked: false` retains the Tried row; DELETE removes the row and its like. Row actions use these operations, lock both controls during a write, and retain the confirmed selection on failure. No server contract changes were made.
- The local notification endpoint returns `unViewedCount` and `unViewedIds`; the client also accepts count-only responses. After a successful view, cached rows and badges now update for count-only responses as well. If the count changes during the request, the invalidated query reconciles it to avoid subtracting twice. Failed requests leave the cache unchanged.
- At the earlier checkpoint, native follow-up was blocked: `bp doctor mobile` found the Metro listener belongs to another checkout and the cached native signature is incompatible. The guarded Codex launcher refused the second iPhone because its ownership record conflicts; ownership verification reported a changed process identity. Frank's iPhone and Metro were preserved. Day/Night navigation and visual launcher/cold-start acceptance still need a verified owned session. Android native verification remains deferred.

### PR 114 final acceptance, December 31

Acceptance was completed from PR source `4a11ce3` with the Friends mapping and Maestro corrections in the working tree. The final PR commit contains these corrections. The target is `release/2.0` at `d82a2ac`.

The iPhone 18 Pro Max (iOS 27.2, Xcode 27.2 build 27B52) was acquired through the guarded Codex launcher on device `76E1E706-4E47-46D1-A0F6-5BE19F48C763`. Metro on port 8082 was verified against this checkout in Jamie test mode. The native build signature was `7b9781f46fb165c2d797bbdbbb06693303f1c26d1f448a1d0ef1d5f42dc2cecb`. Frank's session and the shared services were preserved.

| Acceptance                                             | Result   | Evidence                                                                                                                                          |
| ------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR and integration revisions                           | PASS     | PR source and target verified before testing.                                                                                                     |
| Updates → Friends → Back, Day and Night                | PASS     | `.maestro/heritage-d3d-ios.yaml` passed in each appearance.                                                                                       |
| Tabs, contextual Back and stack history, Day and Night | PASS     | `.maestro/d1-navigation-ios.yaml` passed in each appearance.                                                                                      |
| Icon, splash and cold start, Day and Night             | PASS     | Inspected Springboard and cold-start screenshots. Local captures are under `.expo/verification/codex/heritage-114-visual/`.                       |
| Tried/Like and unread notifications                    | PASS     | Existing contract and focused regression coverage retained. Count-only notification responses can briefly lag until the refreshed query resolves. |
| Android and iPhone 17e native checks                   | DEFERRED | Outside this acceptance scope.                                                                                                                    |

The Friends failure was an application crash after navigation. The backend normalizes the other profile into the second nested relation for either friendship direction. The client now resolves the profile by the other user's ID and handles malformed rows as an error. Focused tests cover normalized and malformed responses. Maestro's center tap was also unreliable with the development-client overlay present; both flows now wait for animation and tap the stable button ID near its leading edge.

Local navigation captures are in `.expo/verification/codex/heritage-114-day/` and `heritage-114-night/`. Screenshots and build outputs remain local. The PR test report records the final CI result. Merge is recommended after final-head CI passes. No merge or deployment was performed.
