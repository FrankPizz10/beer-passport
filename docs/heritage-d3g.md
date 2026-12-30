# Heritage D3g Collections

The [approved handoff](https://drive.google.com/file/d/10hgT-pkyT04_Wb4QbCMd1tAJOnWISZ7c/view) and [manifest](https://drive.google.com/file/d/1OJN1AiVaQ26bX71Tnmx2uef1Wi4gmDTO/view) define the two Collections screens.

## Data and navigation

The catalog supplies collection membership independently of the personal badge
read. Successful membership reads identify empty collections and provide totals.
A successful badge read omits zero-progress collections. Failed or paused reads
leave status unknown. Only the server's earned flag displays a stamp. Counts of
tried beers require a successful personal activity read and known membership.
The activity endpoint returns an unpaginated list. Every row must match the
current profile and its joined beer, with no duplicate beer IDs. An incomplete,
failed, paused or refreshing response leaves individual tried states and counts
unknown. Failed membership reads retain the collection and offer a retry using
the normal bounded query policy.

A durable earned stamp can remain after the current tried count changes.
The detail screen labels the current activity separately from the earned stamp.

Beer rows use the shared artwork slot. The screen shares the catalog, brewery
and category lists and resolves style names from one representative beer per
distinct style. Existing cached detail queries are preferred. This avoids a
detail request for every row while preserving real labels. The full catalog
read is larger than the basic catalog and is cached in memory only.
The current contract has no verified product or style artwork mapping,
so the slot uses AV-10. Opening a beer retains the originating collection ID.
Sharing uses the canonical collection URL.

## Artwork

No new masters or derivatives were added. UI-02 and VISA-01 reuse the
[verified Passport derivatives](heritage-passport.md). DC-02 and AV-10 are
existing approved derivatives. BD-01, BD-02 and BD-05 reuse the
[verified Beer Detail derivatives](heritage-d3f.md). VISA-02 remains unassigned.
The owner-confirmed provenance and original master hashes remain in those records.

## Native acceptance

The guarded iPhone 18 Pro Max launch was refused because the existing Codex
Metro session did not match this branch revision. The live Frank and Codex
sessions were preserved. Day/Night screenshots and visual acceptance remain
pending until the owner releases the conflicting session. Dedicated iPhone 17e
and Android acceptance are deferred.
