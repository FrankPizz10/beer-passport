# Heritage D3c Discover

The approved [Day](https://drive.google.com/file/d/1My5lEu63DZdZlgz4yeul3m079lY95rbQ/view) and [Night](https://drive.google.com/file/d/1-AGkWnTeIs2GcH9fWJ9HOuL5if9RNc48/view) concepts and [implementation handoff](https://drive.google.com/file/d/1xTTB7Sk78aVEsGJzQnJQvjerJHWCuDFU/view) guide this layout. The Heritage flat duotone standard defines the semantic palette.

## Artwork

The approved masters were checked against Drive SHA-256 metadata and the supplied manifest. The app bundles 256 px transparent derivatives in `assets/heritage/discover`, created with `sips -Z 256`. Compass and glass reuse the Home derivatives.

| Master      | Source                                                                           | SHA-256                                                            |
| ----------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| DC-01 Day   | [Master](https://drive.google.com/file/d/17UfUFym7BjGBNeqxi4Ib0dWtazsy1W2W/view) | `d12cf86e8c7163b3f3922ae475118f4de6a3230a5f0eb8da34b5ee849c689828` |
| DC-01 Night | [Master](https://drive.google.com/file/d/1j9Ipw6c_K-QmfRz_4EdqJirdeQ-yjTZy/view) | `9dbc277bb33ec8528dcd68e664f36b556b93cb87b0c612bdac67e2ec4ab7bcf4` |
| DC-02 Day   | [Master](https://drive.google.com/file/d/1hEdmP9G1U1CPEmBuUht-XS6BCuOilBtE/view) | `2cc857d3ecca83bb2a7aa2ac75194b7639ce01782f1012a332e6c8569675e700` |
| DC-02 Night | [Master](https://drive.google.com/file/d/1KwmhOcYhqqf9-JjdTi6Ic4pM3cbcvbNw/view) | `85cf17ef377012424d29a11ecdfec3646307219a4c416d72271a7c2a4b818141` |
| DC-03 Day   | [Master](https://drive.google.com/file/d/1fiekG1jOYpwXX2AYVDWF_xdr_fts26_U/view) | `6c32637c68f79a1bed18f9f05599e0c4b143d99bf323d2451fd193e3e5cf75a8` |
| DC-03 Night | [Master](https://drive.google.com/file/d/13nsOqW1QGn_LSSci-FJOzDLiJDY_4ESb/view) | `c974773a9870e13222be5ae1385d10accae2a683214201f603e80ec0388486ba` |
| DC-04 Day   | [Master](https://drive.google.com/file/d/1bWH-GdcIqMMuWZw-ePF5OMkIucEvL0pk/view) | `959c372d89acada3bef0c7601b557da910b8ab7d03bd994f5130061ea5a1eec2` |
| DC-04 Night | [Master](https://drive.google.com/file/d/1Ww2eYEcQewSVw3jMb1tNBCtuZUq2LAlf/view) | `071846d263520f61a89a6fd558395a0fdaca905086a2aaf9b25cf2377278def6` |

## Data and navigation

Style chips use real server IDs. Brewery counts come from the discovery shelf. The collection API supplies descriptions and difficulty, so the preview uses descriptions in place of unavailable beer/style counts. Progress comes from the signed-in user's badge response and is hidden when unavailable. Unfinished progress is capped at 99% and only the server's earned flag yields 100%. The existing newest-additions shelf supplies the initial beer list. Search retains its existing pagination and sorting of loaded results. No location, ratings, distance or ABV is added. The bell opens the existing Activity notification destination; the tab rename remains D3d.

## Acceptance

The iPhone 18 Pro Max at standard text size was verified in Day and Night using the existing authenticated Alex session and compatible native build. The development client control is visible in the captures.

- [Day](heritage-d3c/discover-day.png)
- [Night](heritage-d3c/discover-night.png)

Dedicated iPhone 17e and Android native acceptance remain deferred. Automated coverage includes navigation, filtering, sorting, pagination, retry states and server-confirmed progress.

## Verification and effort

The local `bp check mobile` passed lint, formatting, TypeScript, all scripted suites and 37 Jest suites with 226 tests. The guarded `bp verify mobile --resume` passed its Home and category flows. Discover navigation and Day/Night screenshots used one additional Maestro flow on the existing iPhone 18 Pro Max session.

Elapsed time through verification was approximately 11 minutes. Session token usage was unavailable from the execution environment. There were three failed focused test invocations during development, one full-check retry after formatting, and one elevated doctor retry after sandbox denial. Native flows required no retries. No native rebuilds were performed.
