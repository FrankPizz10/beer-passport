# Heritage account and onboarding

The approved Account package and handoff are linked in the [Heritage design standard](https://github.com/FrankPizz10/beer-passport-project/blob/main/product/redesign/Heritage_Flat_Duotone_Design_Standard.md). The [Edit Profile handoff](https://drive.google.com/file/d/1wPQlWYiRTk-n-0xn7tql5LHG8PEml3-v/view) specifies shared navigation. Frank approved the Muse-created flat duotone masters. No third-party artwork is introduced.

All ten 1024px Account masters were verified against the [Account manifest](https://drive.google.com/file/d/1jjvBeWRQo0rj3Pq1J69glG2K8b8XUOsQ/view) using SHA-256 before resizing to 256px PNG with macOS sips. Only the derivatives are bundled. The Edit Profile manifest has no new masters.

| Master                        | SHA-256                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| AC-01-pencil-1024.png         | `beb073540c8d9abffb1ee91a906eba37fb2fda49f630cb3e485a7e4962ffa3bb` |
| AC-02-sun-moon-1024.png       | `9ea44d8e984c1b8750d2e408dd9737a7c5269720873347f3aee609f28aac3d5e` |
| AC-03-help-1024.png           | `a61f35c5a9f9bc53d4fa6e112eb04f3afeea2cb6ff6a9175726c681c5a7025a5` |
| AC-04-logout-1024.png         | `de8a3337a8429f88f5f87d2784fde743854e243406d718e69eab8b1169a92d0f` |
| AC-05-trash-1024.png          | `eac4a5a42a1f9dd4b851562e80c07abcfaba050855a4b44acd8db71573c3b291` |
| AC-01-pencil-night-1024.png   | `7ccfce0307e929c321d625bcf91e03a15373e30441d983e2e427ddbc4a5e2369` |
| AC-02-sun-moon-night-1024.png | `b67b84e3ae97ad31ef4528bdcfda0d5d4c6892273705ed586918b0128984fedc` |
| AC-03-help-night-1024.png     | `32bfc2c92cba0a84a6d9d9cc880f04b923f4bea539b84b9b77272d0b572a43f5` |
| AC-04-logout-night-1024.png   | `5d9d40e9fddfca003f30ce23880f546364db221015aaaf893555ab7d3d472a47` |
| AC-05-trash-night-1024.png    | `0748d05ea23cde4d228e9653bd9b0d13fe7c489738e71c96ad94c8a315db5b2f` |

Account and Edit Profile share the caller-scoped privacy endpoint `PUT /api/users/me/privacy`. The returned ID and privacy value must match before displaying the change. Existing followers remain approved and pending requests remain pending when privacy changes. Profile refresh remains separate from Firebase identity.

Username is read-only because the server has no authenticated username update route. Display-name editing and curated avatar selection or clearing have no verified profile update contract for this release. Initials are the fallback. D7 owns curated avatar selection. Account appearance follows the device; there is no stored appearance setting.

Email and password updates require Firebase reauthentication. Email synchronization uses the existing `PATCH /api/users/email` and verifies the returned UID and email. If Firebase succeeds and synchronization fails, the dialog can close and Account offers a sync retry. Each retry checks the current Firebase UID and email and verifies the backend response. After restart, a mismatch with the authenticated self-profile exposes the retry again. When the profile cannot load, the signed-in user can explicitly retry using the current Firebase email. No recovery data is persisted. Account deletion continues through the existing backend-first identity-verification flow.

Create Account and Complete Profile retain Firebase identity on provisioning failure. Availability checks are advisory, and provisioning remains authoritative for uniqueness and recovery. Password reset confirmation does not disclose account existence.

Native Day/Night acceptance requires a compatible guarded simulator session. Dedicated iPhone 17e and Android acceptance remain deferred to the scheduled QA milestone.
