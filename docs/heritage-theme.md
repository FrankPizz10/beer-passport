# Heritage Day and Night theme

The approved Heritage palette is implemented as semantic values in
`theme/palette.ts` and mapped by purpose in `theme/theme.ts`. The app keeps
following the device through `ThemeProvider`; an explicit `appearance` prop
remains available for tests and future overrides.

| Semantic value                 | Heritage Day | Heritage Night |
| ------------------------------ | ------------ | -------------- |
| Canvas                         | `#F7F1E5`    | `#101820`      |
| Surface                        | `#FFFCF5`    | `#19252F`      |
| Header and primary action      | `#102B45`    | `#567086`      |
| Header text                    | `#F7F1E5`    | `#F5F1E8`      |
| Brand ink / earned-stamp label | `#102B45`    | `#102B45`      |
| Primary text                   | `#1C2732`    | `#F5F1E8`      |
| Supporting text                | `#586572`    | `#C0C7C8`      |
| Earned decoration              | `#D7B56D`    | `#E0BD72`      |
| Error                          | `#A6313B`    | `#FF9C9C`      |
| Success                        | `#28634C`    | `#82C6A2`      |
| Communicative boundary         | `#93846C`    | `#65717A`      |

Gold is reserved for earned decoration and uses the brand ink for its label.
Use explicit text and shape for earned, not-yet, and locked states; color alone
does not communicate a stamp state. The existing role `surfaceMuted` resolves
to the approved surface because the token sheet does not define a separate
muted fill. Border roles use the approved boundary color. No extra palette
values are introduced for those aliases.

## Scope of this PR

The semantic palette recolors screens and shared components that already use
`useTheme()`, including Home, Discover, Passport, the bottom tab bar, shared
primitives, and version-gate screens. The notification destination is labeled
**Updates** in the tab bar; its internal `Notifications` route and notification
behavior remain unchanged.

The following legacy-colored surfaces are excluded from this first theme PR and
will remain partially or wholly outside Heritage Day/Night until a separate
screen migration:

- Account and auth: `features/account/AccountScreen.tsx`,
  `ProfileScreen.tsx`, `DeleteAccountButton.tsx`; `features/auth/LoginScreen.tsx`,
  `CreateNewAccount.tsx`, and `CompleteProfile.tsx`.
- Catalog and collections: `features/catalog/BeerScreen.tsx`,
  `BreweryScreen.tsx`, and `CategoryScreen.tsx`;
  `features/collections/AllCollectionsScreen.tsx` and `CollectionScreen.tsx`.
- Social and user search: `features/social/FriendScreen.tsx`,
  `NotificationsScreen.tsx`, and `OtherUserScreen.tsx`, plus
  `features/search/SearchUsersScreen.tsx` / `SearchUsersButton.tsx`.
- Badges and shared legacy styles: `features/library/YourBadgesScreen.tsx`,
  `components/Badge.tsx`, and remaining `theme/styles.ts` consumers.
- The custom header in `app/RootNavigator.tsx` and monitoring utility surfaces.

This scope preserves existing routes and data behavior. It adds no collection
completion, badge award, feed, or analytics behavior.
