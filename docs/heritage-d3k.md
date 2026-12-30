# Heritage D3k: Shared States

The [approved handoff](https://drive.google.com/file/d/1zir_xvc7R3ySMO49FEueE3tiU4IgFSVN/view)
defines the shared loading, empty, offline, error and confirmation surfaces.
Home, Discover, Updates, Passport and collection/beer details use shared
feedback while retaining their existing navigation and actions.

ReadFeedback distinguishes an initial read from a refresh. A failed refresh
leaves the last result visible and offers an explicit retry. Missing progress
remains unknown; only previously confirmed badge rows may show an earned stamp.
No offline write or local saving is implied. Confirmation uses a native modal,
with a focused heading, a cancel action and disabled controls during submission.
Account deletion still runs through the backend-first deletion flow.

Skeletons use the system reduced motion setting and a static gold line.
Artwork is decorative; text and accessible actions carry the meaning. The
semantic Day/Night theme supplies colors and the system controls text scaling.

The [approved package](https://drive.google.com/drive/folders/1e7Kn4EqZSF8lI6NDIGRK4kg6gOgAQmRo)
contains SS-01 through SS-03. Their six 1024px masters matched the source
manifest SHA-256 values before resizing to 192px for the app. The local
manifest records source and derivative hashes. UI-01, UI-02, AV-10 and
AC-05 reuse existing approved artwork; BD-05 remains available for beer
actions. No new artwork associations are inferred.

Native acceptance targets iPhone 18 Pro Max in Day and Night. The guarded
doctor found an incompatible Metro checkout and cached native build signature;
the booted device and running sessions were preserved. Screenshots and native
acceptance remain pending a compatible, owned session. Dedicated iPhone 17e
and Android acceptance are deferred under the hub policy.

## Verification

The pinned Node 24 / npm 10 runtime passed the full mobile check: lint,
formatting, typecheck, all script suites and 55 Jest suites (306 tests).
The final account sign out correction then passed its focused accessibility
suite (10 tests), typecheck and scoped lint.

The first check used the shell's Node 20 and stopped in Expo configuration.
The pinned retry reached simulator ownership tests but sandbox access to
process inspection was denied. The host-access retry passed. No native rebuild
or session shutdown was performed.
