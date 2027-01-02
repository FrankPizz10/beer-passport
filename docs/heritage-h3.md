# H3: Heritage typography and interaction audit

## Status

H3 is in progress. The starting point is mobile release/2.0 at
`0cada3653588f2a70ae415d32a3308d95cd2b219`. Mobile #115 (H1) and #116
(H2) are merged. No shared visual changes have been made yet.

The native baseline is blocked. The iOS doctor found the existing Metro
listener belongs to a different checkout. The local API and PostgreSQL were
stopped; the hub reported multiple stopped Compose stacks and an unverified
shared reservation. `./bp up shared` refused: “Compose project has unleased
containers; preserving them”. Auth was responding under another hub. No
existing session, container or volume was stopped or changed.

The requested iPhone 18 Pro Max Day/Night baseline, final visual comparison,
and enlarged text checks remain outstanding. Do not mark H3 ready for review
until these are complete. The owner must reconcile the shared reservation
through the documented hub recovery workflow, or provide a verified healthy
stack. Then use the guarded Codex launcher with an unoccupied device, Jamie
test mode and the feature checkout. Capture Home, Discover, Beer Detail,
Passport, Collections, Updates, Account and representative controls and
dialogs at standard text size. Record the build signature, revision, device,
appearance and fixture. Use `scripts/capture-ios-screen.py` with the owned
device and expected screen text; keep artifacts under ignored
`.expo/verification/`. Repeat against the final revision and inspect affected
screens, including enlarged text. Do not reuse the other checkout's Metro.

## Source findings

| Audit claim               | Current evidence                                                                                                                                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Narrow scale              | Confirmed: `theme/tokens.ts` defines 15, 16, 24 and 28; `AppText` has body, bodySmall, title, display, button and plain variants. Screen styles also supply sizes.                                                                                           |
| Inconsistent display face | Confirmed: `App.tsx` loads only Fraunces SemiBold as `Fraunces`. Some callers request bold or inherit the AppText bold default; others explicitly use normal or regular. AppText display and title alone use platform sans. Style overrides run last.        |
| Local typography patches  | Confirmed in Home, Discover, Beer Detail, Passport sections, Collections, Updates and Account. StackScreenHeader already supplies the display family. Some legacy screens outside these surfaces share AppText and must be checked before changing defaults. |
| Dynamic Type              | H2 retains scalable text, 48pt targets, responsive stacking and selected limits for brand and tab captions. Preserve those contracts.                                                                                                                        |
| Strong pressed treatment  | Button uses TouchableOpacity with its default feedback. BeerActionToggle uses 0.78 pressed and 0.4 disabled opacity; Back uses 0.76 pressed. Button has no explicit disabled appearance.                                                                     |
| Selection and pending     | Beer actions use paired semantic fills, explicit labels or a check mark, and busy/disabled accessibility state. BeerRowActions holds confirmed values during writes and blocks concurrent mutations. Preserve this behavior.                                 |

## Typography mapping for implementation

| Role                | Current usage                                                    | Proposed treatment                                                                                        |
| ------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Screen title        | Often display variant plus local Fraunces override               | Use the loaded SemiBold face with normal native weight; retain existing size and H2 fitting.              |
| Section heading     | Often title or local text                                        | Keep platform sans emphasis for functional headings; use display only for established editorial headings. |
| Content title       | Frequently body with semibold or local display for catalog names | Keep names in Fraunces where already approved; preserve sans for list labels.                             |
| Body                | AppText body, 16/22 regular                                      | Preserve.                                                                                                 |
| Supporting metadata | bodySmall, 15/20 regular with secondary color                    | Preserve; use semibold only for meaningful emphasis.                                                      |
| Caption             | bodySmall or local styles                                        | Reuse supporting text where appropriate; do not add a smaller scale without evidence.                     |
| Control label       | button, 16 bold                                                  | Keep platform sans; preserve scaling and accessible names.                                                |

This is a proposal, not a completed migration. Do not change AppText defaults
globally without inspecting all consumers. Screen titles, names and controls
must remain distinct. Confirm native rendering before changing metrics.

## Interaction review

Use a consistent restrained pressed treatment for Button, beer toggles and
contextual Back. Keep selected colors and labels from H1, preserve pending
spinners and accessibility state, and give disabled controls a readable
semantic treatment. Check interactive cards and text links separately because
their surfaces differ. No new animations or haptics are needed. The affected
shared primitives also serve auth, version gate, recovery and catalog screens.

## Verification audit

Baseline measured on the isolated worktree at the commit above, Node 24.22.1
and npm 10.9.4. Times are elapsed seconds including npm startup; one run each.
All listed layers passed.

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
| Jest, in band       |   31.37 |

Jest passed 60 suites and 337 tests. The slowest suite timings were Search
5.02s, Navigation 4.71s and Beer Screen 3.91s. These are Jest suite times,
not isolated test timings. The doctor suite exercises mocked environment
failure cases repeatedly; its runtime warrants investigation, but this run
does not establish which subprocess dominates. No Maestro or simulator
startup timing was measured because the guarded stack was unavailable.

Node scenarios protect API, auth, configuration, link and monitoring logic;
Jest/RNTL protects rendering, accessibility and interaction contracts.
BeerRowActions tests mutation outcomes and pending behavior; HeritageActions
checks appearance and selection, while HeritageTextAndTargets checks scaling
and touch dimensions. These overlap in rendered controls but protect distinct
invariants. Maestro covers native journeys and device interactions; visual
inspection covers typography and composition. Existing flows use condition
waits and stable IDs where available. No test was removed or weakened.

For fast shared control work, run `npm run check:heritage`. It selects five
existing suites in one Jest process: 21 tests passed in the baseline run.
Add a directly affected screen suite during consumer work. Run
`./bp check mobile` from the hub before publication; CI additionally runs
Expo checks, export, dependency audit and secrets checks. Use the guarded
native session and `./bp verify mobile --resume` when applicable. This
focused command does not replace required gates.

## Prioritized follow-up

1. Resolve shared service ownership and capture the native baseline.
2. Measure existing Maestro flows and startup separately when a guarded
   session is available; avoid repeated launches solely for timing.
3. Profile the mocked doctor scenarios before considering shared setup or
   process reuse. Preserve independent failure cases.
4. Keep native visual evidence for composition and component tests for
   interaction contracts; review overlapping assertions only when the
   protected invariant is demonstrably duplicated.

## Native acceptance matrix

| Surface                     | Day / Night standard | Enlarged text |
| --------------------------- | -------------------- | ------------- |
| Home                        | Blocked              | Pending       |
| Discover                    | Blocked              | Pending       |
| Beer Detail                 | Blocked              | Pending       |
| Passport                    | Blocked              | Pending       |
| Collections                 | Blocked              | Pending       |
| Updates                     | Blocked              | Pending       |
| Account                     | Blocked              | Pending       |
| Shared controls and dialogs | Blocked              | Pending       |

No H3 screenshots or native comparisons have been captured. The compact
iPhone 17e check is conditional on wrapping risk and a safely available
device. H2 evidence remains historical and does not establish the H3 baseline.

## Local verification and handoff

The focused command passed 5 suites and 21 tests. Repository lint, format
check and TypeScript passed. All existing Node scenario layers passed in the
timed run. No CI run is claimed.

Proposed hub tracking: H3 remains in progress, with source and test audit
complete and native baseline blocked by the unleased Compose project.
The mobile implementation, native comparison, PR and CI remain pending.
The hub tracking worktree could not be created because Safe Git requires a
clean source checkout; the primary hub contains unrelated work. Preserve
that work and use an authorized clean hub checkout for the tracking update.
