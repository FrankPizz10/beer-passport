# Heritage Home artwork and verification

Home uses the approved flat duotone artwork. The design standard in the project hub supersedes the earlier Heritage prototype illustration. The [Home prototype](https://www.figma.com/design/pCcCoU0GnL98jS7Ose8sVO/BeerPassport-%E2%80%94-Heritage-Prototype?node-id=302-1818&page-id=302%3A1737) provides layout context.

## Artwork

The masters remain in the approved Drive packages. Their SHA-256 values were checked against Drive metadata. The app bundles only resized transparent PNGs in `assets/heritage/home`. AV-10 already passes the approved safe-circle check. No master was modified.

| Master        | Source                                                                           | SHA-256                                                            |
| ------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| UI-01 Day     | [Master](https://drive.google.com/file/d/1bNYBI_J69JsqoVUcFQTzWNk4uTDO7RIV/view) | `0b1d205d267846b2fbe0b3a5f9231b3095a9f6565120173afdc3db9dd8361b5b` |
| UI-01 Night   | [Master](https://drive.google.com/file/d/1K2ghlFZlFeig8kGcwXDD_3UydaUqsqja/view) | `f798644a8594d9a654782e8053875e065af7f468658031a8d931bb8925f0ffc7` |
| UI-03 Day     | [Master](https://drive.google.com/file/d/117ZjSpY1-eMUXAs9Entmc971gDxrXkJJ/view) | `ea81847080645f5269b2bca914d1bcce67af8aff87a2eceace03e3cdd385bde4` |
| UI-03 Night   | [Master](https://drive.google.com/file/d/106mttkCH69HyI79mKc5aKPRAjFSDcf1N/view) | `3f50b86a1adbbe345bcd15ceb95a0ad045208b41e1ea73a77057f05863bbb701` |
| UI-04 Day     | [Master](https://drive.google.com/file/d/1QdQanL_wIrMsgcnAgcCREaRpjV9KJ0_g/view) | `272403b5efeeed6e1faf3bded889da2f02d15dcd9f2c6a6790e80d7fc807781d` |
| UI-04 Night   | [Master](https://drive.google.com/file/d/17x6ffW88I9YPRJFcDkJfFIsTF4Irs8qX/view) | `cf12dc153827cc15d1796ac59103161ca4ffd991188fd2ac593f8c20bf097fff` |
| HERO-01 Day   | [Master](https://drive.google.com/file/d/1aK935fZCcZlL4Hn6tgU0B_XkZlriUNii/view) | `58e72dcfd0ad6a9e787cfda0fb09592210cdd5f5c03634a216e1bef1bbf5e425` |
| HERO-01 Night | [Master](https://drive.google.com/file/d/1krqgo1s__Neb6kBnjOtwuUaeZd_uN46x/view) | `c1873d965ae8135cef77f465275b7f48769b59a56d14128cdafc1465171012c6` |
| AV-10 Day     | [Master](https://drive.google.com/file/d/1jbswBlh9y3qLh9QOI8U1yvX0MSQTfg-q/view) | `2057d2ec91154a2974b67cffae985225bd9d3f94577ecb08d63f2e5b90237fd7` |
| AV-10 Night   | [Master](https://drive.google.com/file/d/1vHM9CnenIrWytfBhM_6FtOMe12wyYsSd/view) | `feef25a97f399bf4438c7e0e372859e833e7e4063324f0004b27dd0a849d2080` |

To reproduce the derivatives from the corresponding master, use macOS `sips -Z 192 master.png --out derivative.png` for icons and AV-10, and `sips -Z 1024 master.png --out derivative.png` for HERO-01. The hero is displayed using its right half at the original aspect ratio. Decorative images are hidden from accessibility navigation.

Fraunces SemiBold is bundled through `@expo-google-fonts/fraunces` and loaded as the theme's `Fraunces` family at app entry. A failed font load leaves the app usable.

## Native acceptance

The guarded simulator launch reported stale mobile ownership. The scoped doctor found Docker stopped and the selected simulator unbooted. The resumable verifier was blocked during required inspection. No lease, orphan emulator, or other checkout was modified. Rendered-device acceptance remains **unverified**.

Frank can complete the following after safely reconciling the existing ownership and restoring the local environment.

- Launch synthetic authentication on iPhone 17e through the guarded workflow. Check Home at standard and maximum accessibility text sizes in Day and Night.
- Compare the compass, serif wordmark, welcome copy, right-aligned ship, stat icons, dividers and continuation card with the approved flat standard. Check artwork proportions, contrast, wrapping and touch targets.
- Repeat on a large iPhone, checking the centered content width and scrolling.
- Verify Profile, notifications, Discover, Tried, Likes, Badges and the selected collection destination. Check empty and earned states with suitable seeded accounts.
- Exercise offline loading, reconnect, failed totals and collection retry. Confirm no fabricated counts or earned badges.
- Capture representative compact and large Day/Night screenshots and record any remaining failures. Resume the guarded verifier when ready.

Automated render tests cover artwork selection, navigation, loading and retry behavior. They do not establish rendered-device visual acceptance. Android native verification remains deferred.

## D3a progress freshness and layout review

Home reads the signed-in user's badges through `useYourBadges`. The query key is
`userKeys.badges(uid)`; the continuation card uses unfinished progress and stamps
use only the server's `earned` flag. Rounded unfinished percentages are capped
at 99 for both visible text and accessibility values.

Beer log and unlog mutations invalidate `userKeys.root(uid)`, which includes
the badge list and count keys. Active queries refetch; inactive queries remain
invalidated. When a save needs the badge response for its confirmation,
`refreshOwnBadges` instead invalidates the exact list without refetching, then
`useSavedCollectionProgress.refresh` cancels any earlier read and fetches the
same key after the write. Home's `useYourBadges` also refetches on focus even
when cached data is fresh (`refetchOnMount: false` does not disable that focus
effect). Thus returning to Home refreshes both the continuation and stamps.
Home separately invalidates its summary on focus. Collection catalog queries
contain global metadata, not user progress, and need no log invalidation.

Home stacks the header, hero and totals when width is below 340 or font scale
exceeds 1.4; otherwise the header can wrap and the content is capped at 760.
The screen scrolls vertically. These thresholds do not establish actual text
wrapping or touch target quality on devices. Check compact widths and maximum
accessibility text in the native acceptance checklist above; no rendered
evidence is available for changing the thresholds yet.
