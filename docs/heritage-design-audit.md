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
- Native follow-up is blocked: `bp doctor mobile` found the Metro listener belongs to another checkout and the cached native signature is incompatible. The guarded Codex launcher refused the second iPhone because its ownership record conflicts; ownership verification reported a changed process identity. Frank's iPhone and Metro were preserved. Day/Night navigation and visual launcher/cold-start acceptance still need a verified owned session. Android native verification remains deferred.

### PR 114 final acceptance, December 31

The reviewed source was `e6ba483ebe7ca718f3f063543a4cb23646eb6f8c` against `release/2.0` at `d82a2ac3a9a3e59ea038b16cea5cc5cadd62537b`. [CI run 206](https://github.com/FrankPizz10/beer-passport/actions/runs/52876219983) passed all five checks. The local mobile check passed 317 Jest tests and the scenario suites.

| Acceptance                                                   | Result   | Evidence                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR head and integration base                                 | PASS     | Remote heads and PR metadata matched the reviewed revisions.                                                                                                                                                                                                                          |
| Owned iPhone 18 Pro Max                                      | BLOCKED  | Codex device `76E1E706-4E47-46D1-A0F6-5BE19F48C763` has a conflicting lease. The recorded PID 82366 is absent, but BeerPassport is still running on the device. The guarded launcher refused acquisition.                                                                             |
| Native build                                                 | PASS     | For that device, Xcode 27.2 build 27B52 and the current native inputs matched cached signature `7b9781f46fb165c2d797bbdbbb06693303f1c26d1f448a1d0ef1d5f42dc2cecb`. This does not establish which JavaScript the running app loaded.                                                   |
| Metro and shared services                                    | BLOCKED  | Port 8082 had no listener. Port 8081 belonged to Frank's session on device `00B83215-0143-4C4C-B824-6E82B2AF2E33`. The API health and Auth Emulator probes responded. The default local Postgres container was stopped, and shared service ownership still needs launcher validation. |
| Updates → Friends → Back, Day and Night                      | BLOCKED  | The guarded session could not start. The revised Maestro flow has not run on this head.                                                                                                                                                                                               |
| D3d and D1 navigation flows, tab history and contextual Back | BLOCKED  | No verified session serving this head was available for either flow. Earlier render tests passed.                                                                                                                                                                                     |
| App icon, splash and cold start, Day and Night               | BLOCKED  | Prior asset and build checks passed. Visual acceptance and screenshots could not be captured from a verified session.                                                                                                                                                                 |
| Tried/Like and unread smoke tests                            | DEFERRED | Existing focused tests and prior Night Beer Detail evidence cover the requested behavior. No new smoke test was needed to investigate the ownership blocker.                                                                                                                          |
| Android and iPhone 17e native checks                         | DEFERRED | Remain scheduled for the applicable epic or D8 QA.                                                                                                                                                                                                                                    |

Frank should establish whether the running app on the Codex device is still in use. Once the owner has released that session, reconcile its orphaned lease through reviewed local maintenance and start the guarded Codex launcher from this checkout with the Jamie account. Confirm service ownership and the current Metro source before running both flows in Day and Night and capturing the launcher and cold start. Preserve Frank's device and Metro session.

Merge readiness remains blocked on native visual acceptance. No source changes were needed for this follow-up.
