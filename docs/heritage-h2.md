# H2 Heritage touch targets and Dynamic Type

## Source findings

| Finding                                         | Result                                                                                                                                                                                                                                                         |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile text links                              | Confirmed. Edit profile, View all and retry links had no minimum target. Each now has a 48pt minimum height and its own accessible button label.                                                                                                               |
| Email verification close                        | Confirmed. The 22pt icon plus 4pt padding produced a nominal 30pt target. The control now occupies at least 48 × 48pt inside the card.                                                                                                                         |
| Search clear                                    | Partly confirmed. The 20pt icon had 10pt hit slop, which can yield 40pt and is constrained by the parent. The clear control now occupies 48 × 48pt in the search row without overlapping the input.                                                            |
| Compact beer actions                            | The 44pt controls met the Apple minimum but fell below the Heritage 48pt contract. Both now occupy 48 × 48pt with separate targets and unchanged artwork.                                                                                                      |
| Auth visibility, shared buttons and header Back | The existing targets already have a 48pt minimum. No hit slop is needed.                                                                                                                                                                                       |
| Auth form fields                                | The form heading and inputs already follow system scaling. Only the decorative wordmark is capped. The visibility control already has a 48pt target.                                                                                                           |
| Scaling restrictions                            | Confirmed in recovery, connectivity, shared buttons and navigation. Recovery and content labels now scale. The auth wordmark and tab captions retain their 130% cap for brand and navigation space. Full tab names remain available to accessibility services. |

Dimensions above are layout minima or source-derived estimates. Native hit testing also depends on ancestor bounds.

## Layout

At larger text sizes, compact search, catalog and collection rows stack their actions below the content. Beer Detail actions and Account rows also stack when space is constrained. Route titles fit their available width at accessibility sizes, and decorative initials fit their artwork. Recovery and verification dialogs scroll. Existing navigation, data, auth, artwork and mutation behavior are unchanged.

The shared breakpoint stacks at a font scale of 1.5 or higher, or at widths up to 390pt from 1.25. Tests cover standard and enlarged widths and scales, target dimensions, button states, and the search clear interaction.

## Native evidence

Before and after screenshots on iPhone 17e, Night, maximum accessibility text

- [Profile before](heritage-h2/compact-night-max-profile-before.png) and [after](heritage-h2/compact-night-max-profile-after.png)
- [Search before](heritage-h2/compact-night-max-search-before.png) and [after](heritage-h2/compact-night-max-search-after.png)

The search captures have different keyboard visibility. The Profile capture shows the initial region of the screen, with the rest reachable by scrolling. Captures use the seeded local test account.

VoiceOver focus and announcements require a separate native listening pass. Static roles, labels, selected, disabled and busy states are covered by automated tests. No VoiceOver listening pass is claimed.

## Verification

The guarded local iOS sessions used the seeded Auth Emulator account. The
read-only Maestro flow exercised Beer Detail actions, Discover search and
clear, and Passport navigation.

| Device                      | Appearance | Standard | Large accessibility | Maximum accessibility |
| --------------------------- | ---------- | -------- | ------------------- | --------------------- |
| iPhone 18 Pro Max, iOS 27.2 | Day        | Pass     | Pass                | Pass                  |
| iPhone 18 Pro Max, iOS 27.2 | Night      | Pass     | Pass                | Pass                  |
| iPhone 17e, iOS 27.2        | Day        | Pass     | Pass                | Pass                  |
| iPhone 17e, iOS 27.2        | Night      | Pass     | Pass                | Pass                  |

The iPhone 18 Pro Max Home and Category guarded verifier passed. Profile,
Account and the sign-out confirmation were also inspected at maximum text
on the compact device, including scrolling to and cancelling the dialog.
Login, password recovery and registration were checked on the iPhone 18
Pro Max in both appearances at standard and maximum text sizes. The
maximum-size pass exposed word breaks in the auth headings, which now fit
their available width.
The development tools overlay initially intercepted the clear control on
the larger simulator. The matrix passed after disabling that overlay in
the owned simulator.

The full `bp check mobile` suite passed locally, including lint, formatting,
TypeScript, all Node scenarios and 60 Jest suites with 337 tests.
`npx expo install --check` and `npx expo-doctor` also passed, with 20 of 20
doctor checks successful. The final Maestro YAML and this document passed
the formatting check. Android native verification remains out of scope.
