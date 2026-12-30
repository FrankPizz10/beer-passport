/**
 * Query-key factories for the beers domain (P0.3).
 *
 * Conventions (see `docs/api-and-data.md`):
 * - Keys are arrays built ONLY by these factories — never hand-assembled
 *   at a call site — so invalidation prefixes stay predictable.
 * - Catalog data (beers, collections) is global: the same for every user,
 *   keyed without an identity.
 * - User-specific data is scoped by Firebase UID under `["user", uid, …]`.
 *   One prefix invalidation (`userKeys.root(uid)`) therefore reaches every
 *   cache entry derived from that user's state, and a different user's
 *   keys are never addressable by accident.
 */

/** Placeholder identity for signed-out renders; such queries are disabled. */
export const SIGNED_OUT_UID = "signed-out";

export const beerKeys = {
  root: ["beers"] as const,
  basicCatalog: () => ["beers", "basicCatalog"] as const,
  catalog: () => ["beers", "catalog"] as const,
  breweryNames: () => ["beers", "breweryNames"] as const,
  categoryNames: () => ["beers", "categoryNames"] as const,
  detail: (beerId: number) => ["beers", "detail", beerId] as const,
  /** Collection memberships of one beer (collection_beers rows). */
  collectionsForBeer: (beerId: number) =>
    ["beers", "collections", beerId] as const,
};

export const collectionKeys = {
  root: ["collections"] as const,
  list: () => ["collections", "list"] as const,
  detail: (collectionId: number) =>
    ["collections", "detail", collectionId] as const,
  beersInCollection: (collectionId: number) =>
    ["collections", "beers", collectionId] as const,
};

export const userKeys = {
  root: (uid: string) => ["user", uid] as const,
  userBeer: (uid: string, beerId: number) =>
    ["user", uid, "userBeers", beerId] as const,
  userBeers: (uid: string) => ["user", uid, "userBeers"] as const,
  triedBeers: (uid: string, profileId?: number) =>
    profileId === undefined
      ? (["user", uid, "triedBeers"] as const)
      : (["user", uid, "triedBeers", profileId] as const),
  collectionTried: (uid: string, profileId: number) =>
    ["user", uid, "triedBeers", profileId, "collectionActivity"] as const,
  likedBeers: (uid: string, profileId?: number) =>
    profileId === undefined
      ? (["user", uid, "likedBeers"] as const)
      : (["user", uid, "likedBeers", profileId] as const),
  userBeerCounts: (uid: string) => ["user", uid, "userBeerCounts"] as const,
  badges: (uid: string, profileId?: number) =>
    profileId === undefined
      ? (["user", uid, "badges"] as const)
      : (["user", uid, "badges", profileId] as const),
  completedBadgeCount: (uid: string) =>
    ["user", uid, "badges", "completedCount"] as const,
};
