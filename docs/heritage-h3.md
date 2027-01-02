# H3 Heritage typography and interaction review

## Scope and evidence

H1 (#115) and H2 (#116) are merged. The mobile baseline is
`0cada3653588f2a70ae415d32a3308d95cd2b219`. The initial audit commit
changes documentation and the focused test command only. No palette, artwork,
navigation, data, authentication or mutation behavior changes are included.

| Audit finding         | Source review                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Narrow scale          | Confirmed. AppText uses a small set of roles and screens supply additional sizes. Existing sizes remain in place because the native baseline supports the current hierarchy. |
| Display weight        | Confirmed. App.tsx loads Fraunces SemiBold as Fraunces. Some consumers also request bold. The shared display style selects the loaded face with normal native weight.        |
| Local typography      | Confirmed on the seven reviewed surfaces. Equivalent editorial headings and catalog names now use the shared style. Functional labels remain system sans.                    |
| Dynamic Type          | H2 scaling, touch targets and responsive controls remain in place. No global text-size changes.                                                                              |
| Press feedback        | Confirmed. Button used TouchableOpacity, beer toggles and Back used different opacity values. Shared Pressable feedback now uses 0.82 pressed and 0.55 disabled.             |
| Selection and pending | Existing labels, paired fills, busy announcements, spinner and server-confirmed beer actions are preserved. BeerRowActions inherits the toggle treatment.                    |

## Typography roles

| Role                             | Before                                     | After                                                                     |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| Screen title                     | Display family with local weight overrides | Shared display face, existing size and fitting                            |
| Section heading                  | Local Fraunces or system emphasis          | Shared face for existing editorial headings, sans for functional headings |
| Content title                    | Local display or system semibold           | Shared face where already editorial, sans elsewhere                       |
| Body                             | AppText body, 16/22                        | Unchanged                                                                 |
| Supporting metadata and captions | AppText bodySmall, 15/20, or local sizing  | Unchanged                                                                 |
| Control label                    | AppText button, system sans                | Unchanged                                                                 |

The shared face avoids requesting a synthetic second bold weight. This
intentionally reduces excess emphasis on some titles while retaining the
existing layout. Shared headers, dialogs and state views also serve auth,
version gate, recovery and catalog screens. Those consumers retain their
sizes and accessibility contracts. Home and Discover cards and text actions use the shared pressed treatment.
Their touch dimensions and surface-specific styling remain unchanged.
Other legacy cards retain their existing behavior.

## Interaction treatment

Buttons, Back and beer actions use restrained pressed feedback. Disabled
buttons and toggles remain readable and cannot be activated. Loading buttons
retain the spinner and busy/disabled accessibility state. Try/Tried and
Like/Liked retain equal hierarchy and their distinct selected labels and
fills. No animations, haptics or optimistic state were added.

## Native comparison

Primary device is the owned iPhone 18 Pro Max simulator, iOS 27.2, UDID
`448AEA79-8C15-4AF7-A3B9-0F756192618A`. The guarded development client used
the H3 checkout, local API/Auth Emulator and seeded Jamie account, standard
text size and matching Day/Night appearances. Native build signature
`a2405dd1a2b14a3fb1e9d9803590a14a6686dbab8738d3d10288015e7016f2a8`.
The build was reused for JavaScript-only edits.

Local artifacts are under ignored `.expo/verification/h3/`. The
`day-comparison.png` and `night-comparison.png` sheets place baseline above
the implementation. Individual images are in baseline-day, baseline-night,
after-day and after-night. Dialog images in those folders did not capture
the modal reliably and must not be used as dialog evidence.

| Surface                     | Day/Night comparison                           | Review                                                                                              |
| --------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Home                        | Captured                                       | Welcome hierarchy, artwork and spacing retained                                                     |
| Discover                    | Captured                                       | Search, filters, collection rows and headings retained                                              |
| Beer Detail                 | Captured                                       | Artwork, metadata and paired actions retained                                                       |
| Passport                    | Captured                                       | Stamps and collection hierarchy retained                                                            |
| Collections                 | Captured                                       | Progress and row density retained                                                                   |
| Updates                     | Captured                                       | Recent entries and heading retained                                                                 |
| Account                     | Captured                                       | Settings hierarchy and rows retained                                                                |
| Shared controls and dialogs | Beer actions visible, modal capture incomplete | Pressed/disabled/pending contracts covered by component tests; modal visual comparison remains open |

No unintended standard-size changes were observed on the seven surfaces.
Targeted enlarged-text automation passed on Home, Account and the sign-out
dialog at accessibility-large. Screenshots are in the local enlarged
folder. An earlier navigation attempt failed while the development client
floating Tools control overlapped the profile button.
Compact iPhone 17e verification is deferred because the changes retained
existing text metrics and no additional device was reserved. Full
accessibility and compact-device acceptance remain in D8.

## Testing and efficiency

Baseline on Node 24.22.1 and npm 10.9.4, one timed run per layer including
npm startup. Seconds are observations, not controlled benchmarks.

| Layer               | Seconds |
| ------------------- | ------: |
| config              |    1.18 |
| api                 |    4.93 |
| gate                |    0.59 |
| auth                |    0.66 |
| links               |    0.87 |
| monitoring          |    0.99 |
| analytics           |    0.44 |
| metro               |    1.40 |
| simulator-selection |    0.53 |
| ios-doctor          |   30.06 |
| ios-verify          |    0.82 |
| Jest in band        |   31.37 |

Baseline Jest passed 60 suites and 337 tests. Slowest suites were Search
5.02s, Navigation 4.71s and Beer Screen 3.91s. The final full local check
passed 60 suites and 339 tests, with Jest reporting 7.51s. Cache and
execution settings differ, so the times do not establish a speedup.

Node scenarios protect deterministic configuration, API, auth, links,
monitoring and other contracts. RNTL protects rendering and accessibility.
BeerRowActions verifies mutation behavior while HeritageActions checks
selection and disabled/busy rendering. These cover different failure modes.
Maestro covers native journeys, and screenshots cover composition. Existing
flows use condition waits and stable IDs where available. No tests or CI
gates were removed. The focused `npm run check:heritage` selects five suites
in one process and passed 23 tests after implementation.

Use the focused command during shared control changes, add affected screen
suites for consumer work, and run `./bp check mobile` before a PR with the
pinned runtime. Use the guarded native launcher for visual changes and the
resumable verifier for critical journeys. CI remains required.

Prioritized follow-up

1. Profile the mocked iOS doctor scenarios before considering shared setup.
2. Record native startup and Maestro timings separately in existing flows.
   The cold H3 bundle took approximately 163 seconds. The final existing Heritage H2 and authenticated smoke flows passed in
   23s and 13s respectively, 37s combined. Earlier visual runs included
   screenshot acquisition and are not directly comparable.
3. Verify modal capture and enlarged-text dialogs with reliable native
   evidence. Preserve independent flows and device ownership checks.
4. Review duplicated assertions only when their protected invariant is
   demonstrably identical. Keep native coverage for platform behavior.

## Verification

The existing `heritage-h2-ios` and `authenticated-ios` Maestro flows passed
on the owned simulator. Expo dependency alignment and Expo Doctor passed locally. The local
`./bp check mobile` passed lint, format, TypeScript and all Node
scenarios and Jest tests with Node 24. An initial shell run used unsupported
Node 20 and failed in Expo tooling. The pinned runtime resolved it. CI and
PR status are recorded on the pull request.
