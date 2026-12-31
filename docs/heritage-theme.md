# Heritage Day and Night theme

The approved Heritage palette is implemented as semantic values in
`theme/palette.ts` and mapped by purpose in `theme/theme.ts`. The app keeps
following the device through `ThemeProvider`; an explicit `appearance` prop
remains available for tests and future overrides.

## Palette

These values are the canonical Heritage palette, synced in the Dec 2026
design session to the Heritage artwork itself: the Primary Flow Concept and
the Design Assets library (icons, stamps, scenes, and splash screens) are the
visual source of truth, and this sheet is their code counterpart. When art
and code disagree, the art wins and this sheet and `theme/palette.ts` are
updated to match.

| Semantic value                 | Heritage Day | Heritage Night |
| ------------------------------ | ------------ | -------------- |
| Canvas                         | `#FAF7F1`    | `#081723`      |
| Surface                        | `#FFFCF5`    | `#142F44`      |
| Header and primary action      | `#142F44`    | `#142F44`      |
| Header text                    | `#FAF7F1`    | `#FAF7F1`      |
| Banner (hero)                  | `#081723`    | `#142F44`      |
| Banner text                    | `#FAF7F1`    | `#FAF7F1`      |
| Brand ink / earned-stamp label | `#142F44`    | `#142F44`      |
| Primary text                   | `#1C2732`    | `#FAF7F1`      |
| Supporting text                | `#586572`    | `#C0C7C8`      |
| Earned decoration              | `#D5B06B`    | `#EECC70`      |
| Gold linework                  | `#9E6E18`    | `#D5B06B`      |
| Error                          | `#A6313B`    | `#FF9C9C`      |
| Success                        | `#28634C`    | `#82C6A2`      |
| Communicative boundary         | `#93846C`    | `#65717A`      |

Beer pour amber `#F1A104` exists in the palette as a shared decorative
value for glass and pour illustration accents. It is never text, never a
state, and never a surface.

Gold is reserved for earned decoration and uses the brand ink for its label.
Use explicit text and shape for earned, not-yet, and locked states; color alone
does not communicate a stamp state. The existing role `surfaceMuted` resolves
to the approved surface because the token sheet does not define a separate
muted fill. Border roles use the approved boundary color. No extra palette
values are introduced for those aliases.

### Contrast (WCAG ratios, computed from the values above)

| Pair                                  | Ratio | Use                           |
| ------------------------------------- | ----- | ----------------------------- |
| Day primary text on Day canvas        | 14.17 | Body text                     |
| Day supporting text on Day canvas     | 5.58  | Captions and metadata (13px+) |
| Day ink on Day canvas                 | 12.92 | Titles                        |
| Banner text on Day banner             | 16.97 | Hero banner text              |
| Day ink on Day earned gold            | 6.75  | Earned stamp labels           |
| Day error on Day surface              | 6.56  | Error text                    |
| Day success on Day surface            | 6.88  | Success text                  |
| Night primary text on Night canvas    | 16.97 | Body text                     |
| Night primary text on Night surface   | 12.92 | Card text                     |
| Night supporting text on Night canvas | 10.58 | Captions and metadata         |
| Night ink on Night earned gold        | 8.89  | Earned stamp labels           |
| Night error on Night canvas           | 9.06  | Error text                    |
| Night success on Night canvas         | 9.12  | Success text                  |
| Day gold linework on Day canvas       | 4.18  | Decorative linework only      |

Gold linework in Day sits below the text threshold by design: it is the
engraved line color of the artwork, for borders, rules, and illustration at
display scale, never for words.

## Typography

The Heritage type style has two voices:

- **Display serif: Fraunces.** Used for the wordmark, screen titles, and
  beer, brewery, and collection names: the moments that should feel like
  the printed passport book. Weights: SemiBold for titles, Bold for the
  wordmark and hero moments. Never for body copy, stats, or controls.
- **Body: platform sans.** SF on iOS, Roboto on Android, set by not naming
  a family. All body text, labels, captions, and controls. Counts and
  stats use tabular figures so numbers do not jitter as they change.

Sizes and weights come from the existing scales in `theme/tokens.ts`
(`fontSizes`, `fontWeights`, `lineHeights`). The display family is named
by the `fontFamilies.display` token in the same file. Secondary text keeps
a 13px floor; below that the supporting-text contrast margin gets thin.

Font loading status: `expo-font` is installed and registered as a plugin.
Fraunces SemiBold is bundled through `@expo-google-fonts/fraunces` and
loaded at app entry under the `fontFamilies.display` token. Consumers
fall back to the platform font if loading fails.

## Scope of this PR

The semantic palette recolors screens and shared components that already use
`useTheme()`, including Home, Discover, Passport, the bottom tab bar, shared
primitives, and version-gate screens. The notification destination is labeled
**Updates** and opens from the Home notification button. Its internal
`Notifications` route is a stack screen. Home displays the unread count,
and opening Updates marks the unread items in the loaded list as viewed.

These screens still use legacy typography or styling structure, so they do not
automatically adapt to Heritage Night. Their shared color aliases now use the
Heritage Day palette; migrating each screen to semantic `useTheme()` roles
remains a separate cleanup:

- Account and auth: `features/account/DeleteAccountButton.tsx`;
  `features/auth/LoginScreen.tsx`,
  `CreateNewAccount.tsx`, and `CompleteProfile.tsx`.
- Collections: `features/collections/AllCollectionsScreen.tsx` and
  `CollectionScreen.tsx`.
- Social and user search: `features/social/FriendScreen.tsx`,
  `OtherUserScreen.tsx`, plus
  `features/search/SearchUsersScreen.tsx` / `SearchUsersButton.tsx`.
- Badges and shared legacy styles: `features/library/YourBadgesScreen.tsx`,
  `components/Badge.tsx`, and remaining `theme/styles.ts` consumers.
- Monitoring utility surfaces.

This scope preserves existing routes and data behavior. It adds no collection
completion, badge award, feed, or analytics behavior.

### BP-106A — Heritage Updates

Updates uses semantic Heritage Day/Night roles for its single title, consistent
notification cards, and unread marker. Loading, empty, and error states continue
to use the shared primitives. Opening the screen marks unread items from the
loaded list as viewed; Home's unread-count query is invalidated only after the
server confirms the update. Badge, friend, and collection notices open their
corresponding destination screens. Unknown notification kinds remain inert.

The current `/api/notifications` response contract contains no profile or
collection target IDs. The client therefore never derives IDs from message
text; direct-to-profile or direct-to-collection navigation requires a verified
server target contract in a later change.

### BP-106B — Profile and account

`ProfileScreen` and `AccountScreen` use Heritage theme roles and shared
primitives, with compact contextual Back navigation and grouped profile
destinations. Sign-in settings, sign-out, and account deletion are distinct
controls. Existing provider-aware logout, reauthentication, and deletion
orchestration remain in place.

### BP-106C — Friends and public profiles

Friends and user search use Heritage list rows with initials avatars and
contextual Back navigation. Friends has a clear Find friends entry point;
search filters the existing user directory by username. Public profile Tried,
Favorites, and earned badge sections load only after friendship is confirmed.
Private/forbidden, pending, loading, empty, and unavailable states are
presented separately. A 202 response from the existing friend-add endpoint is
shown as a pending request and never grants access to profile sections.

### BP-106D — Authentication and onboarding

Login, account creation, password recovery, and profile completion use a
shared Heritage auth form layout. The masthead and screen titles use the
display serif token; labels, copy, and controls use platform sans. Form
surfaces, text, borders, errors, and actions resolve through semantic theme
roles in both Day and Night appearances. Each field has a visible label and
an accessibility label, email/password autofill hints, sensible keyboard
types and return actions, and password visibility controls. Forms scroll when
the keyboard or small viewport reduces available height. Validation and
recoverable feedback stay visible in the form; pending actions expose busy
and disabled accessibility states.

These presentation changes preserve Firebase identity, provider account
linking, verification, profile provisioning, and password reset behavior.

### BP-106E — Brewery and Category

Brewery and Category use semantic Heritage surfaces and a shared catalog
layout. Detail and beer lists are validated independently through the typed
API client, with distinct loading, missing, empty, and retry states. Category
results are labeled trending because the current endpoint returns a limited
trending list, not the complete category inventory. Beer rows preserve the
existing Beer detail navigation and back behavior.

## H1 contrast and appearance

The approved palette remains unchanged. The shared filled action keeps its navy
surface and gains a visible Night gold outline. Day uses a navy outline.
Decorative gold linework remains available for artwork, rules and progress
graphics. Text uses the separate `accentText` role, which resolves to Day
brand ink and Night gold linework. The selected Tried fill uses earned gold
with brand ink, matching the readable pairing already used on earned surfaces.
Try/Tried and Like/Liked retain equal sizing and explicit state labels. Compact
selected controls also show a check mark.

### Contrast evidence

Ratios use WCAG relative luminance, rounded here for display. The tests compare
unrounded values. [WCAG 2.2 text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
requires 4.5:1 for normal text and 3:1 for large text.
[Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
uses 3:1 for visual information needed to identify controls or states.
[Use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
also requires a visible alternative when color conveys information.

| Pair                                |      Before | After |
| ----------------------------------- | ----------: | ----: |
| Night primary fill / canvas         |        1.31 |  1.31 |
| Night primary outline / canvas      |  No outline |  8.86 |
| Night primary outline / surface     |  No outline |  6.75 |
| Night primary text / fill           |       12.92 | 12.92 |
| Day gold text / canvas              |        4.18 | 12.92 |
| Day gold text / surface             |        4.36 | 13.48 |
| Day selected Tried text / fill      |        4.18 |  6.75 |
| Day selected Tried outline / canvas | 4.18 (fill) |  4.18 |

The Night primary fill remains close to its surroundings, especially on cards.
The outline identifies its boundary. The original label contrast already
passed. Decorative gold linework and artwork do not require normal-text
contrast. The Day selected Tried fill is 1.92:1 against the canvas and retains
a darker gold outline for its boundary.

### Source inventory

The audit did not enumerate its nine sites. Source inspection found ten
text-role locations using gold linework, including conditional locations.
These are Login's two recovery/registration links, Discover's three browse
actions and collection action, collection progress percentage, completed
collection status, the collection detail earned message, and Passport
collection percentage. All now use `accentText`. The selected Tried control
used gold as a fill with cream text and is handled separately. Remaining
linework uses include borders, progress tracks, focus indicators and artwork.
No raw palette values or artwork changed.

Auth startup recovery and the invalid-link notice use the active theme.
The error boundary resolves the same semantic theme from the device appearance
without depending on the theme provider. Session, navigation, recovery and
monitoring orchestration remain unchanged.

### Native verification

The iPhone 18 Pro Max was checked in Day and Night at standard and
accessibility-large text sizes. Local screenshots are under
`.expo/verification/codex/h1/{before,after}/`. They remain ignored local
artifacts. The Account update dialog supplies the shared primary-action
comparison. Beer Detail supplies selected and unselected controls. Discover
and Account were inspected for wrapping, spacing and appearance. The invalid
link notice was reproduced safely. Auth initialization failure was not induced. The root boundary fallback and
retry were tested without a theme provider in both appearances. The compact
iPhone 17e check was deferred because a separate simulator was booted and
shared service ownership could not be established safely. Include it in
integrated D8 QA.
