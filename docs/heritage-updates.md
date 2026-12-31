# Heritage D3d Updates

The [Updates handoff](https://drive.google.com/file/d/1mDo5occwebnqXQ1MJ1PwLGtLJ87NceZL/view) and [Discover handoff](https://drive.google.com/file/d/1xTTB7Sk78aVEsGJzQnJQvjerJHWCuDFU/view) guide the layout. The [approved artwork folder](https://drive.google.com/drive/folders/1Z1hybNkq-GMaMi2vWYLaYv0UoDOr_2tx) contains the UP-01 masters and manifest.

## Artwork

The downloaded masters matched the manifest and Drive SHA-256 metadata. The app bundles transparent 256 px derivatives made with `sips -Z 256`.

| Artwork                                                                               | Master SHA-256                                                     | Bundled SHA-256                                                    |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| [UP-01 Day](https://drive.google.com/file/d/1BvplLGzxMoVbzVfJnqaK6kkyTyVT72BT/view)   | `ef838f9ba70822603c88122b4723bf883ae34054035d5c6c1632cf4b628b49bf` | `4e28f22dae77f7733acab4eabfe22b484cfb95a3425666ede062eea66e2b817a` |
| [UP-01 Night](https://drive.google.com/file/d/1I2OCLTfT6VjEkqpPChXFf7QQ14FnyJxf/view) | `059e2f482e5ae5af22c35867c9be55b44359a1e44f6ad34823654c1b3e34bc9e` | `8fe45cd573491c0c5d9a379b7e8368f41a821ba6c32d243a107b566cbb33b289` |

The heading reuses UI-02, notification artwork reuses UI-01, UI-03, UI-04 and AV-10, and the tab uses DC-04. The inverse tab bar uses the Night bell in both appearances for contrast.

## Behavior

The visible tab and heading say Updates. The existing `ActivityTab` and `Notifications` route identifiers remain unchanged for navigation and deep links. Notifications are loaded through the authenticated typed client and marked viewed on entry as before. After the view request succeeds, its confirmed notification IDs are marked viewed in the cached list and removed from the cached server-provided unread IDs. The unread query is invalidated to reconcile any newly arrived updates. A failed view request preserves the unread indicators and can be retried on a later focus or reconnect. Unknown types use the compass and have no navigation action.

Incoming requests use the existing caller-scoped `GET /api/friends/requests` and the existing approve/decline POST routes. A request remains visible until the server confirms the action. Failed actions are not automatically retried, and the request list is refreshed to reconcile possible server-side completion. Initials are used when the response supplies no approved avatar. No user IDs or message bodies are added to analytics or monitoring.

Timestamps use the server's updated time, falling back to created time when absent. Missing or invalid times are omitted. No location, messaging, or new backend contracts are introduced.

## Verification

The targeted Maestro flow `.maestro/heritage-d3d-ios.yaml` passed on the existing iPhone 18 Pro Max, iOS 27.2, in Day and Night with the authenticated Alex test session. The existing native build and healthy services were reused. The development client Tools control is visible in the captures.

- [Day](heritage-d3d/updates-day.png)
- [Night](heritage-d3d/updates-night.png)

The final local `bp check mobile` passed lint, formatting, TypeScript and all scripted suites, including 37 Jest suites with 229 tests. The focused navigation and social run passed 24 tests.

The simulator account displayed read badge notifications and no incoming requests. Render tests cover pending, successful and failed request actions, unread marking, unknown types, offline and retry states. Dedicated iPhone 17e and Android native acceptance are deferred. Native request and unread visual acceptance remains open.

## Effort

Work began at 07:22:55 UTC on 2026-12-29. Validation completed in approximately 9 minutes. Session token usage and remaining token budget were unavailable from the execution environment. Two focused test attempts failed while correcting test mocks and asynchronous test handling. The initial sandboxed iOS doctor could not access Docker or CoreSimulator, and its elevated retry passed. Day and Night flows were repeated once after adjusting read-row styling. No native rebuilds were performed.
