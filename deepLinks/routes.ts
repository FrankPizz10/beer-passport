/**
 * Canonical deep-link route table (P0.5, hub §14 row P0.5).
 *
 * This module is the single source of truth for which links the app
 * accepts and where they go. It is deliberately free of React Native
 * imports so the parser and coordinator built on it are headlessly
 * testable (scripts/test-links.mjs).
 *
 * Canonical form: `https://web.beer-passport.com/<segment>/<id>` (and
 * the equivalent `beerpassport://<segment>/<id>`). Every legacy shape
 * that exists in the codebase or in shared messages resolves to the
 * same canonical destination:
 *
 * - Path form from the old React Navigation linking config:
 *   `beers/:id` (App.tsx, removed in P0.5 in favor of this pipeline).
 * - Query form the old DeepLinkContext parsed and BeerScreen still
 *   shares: `https://web.beer-passport.com/beers?id=<id>`,
 *   `beerpassport://beer?id=<id>`.
 * - The commented-out `Linking.createURL("beer", ...)` form in
 *   BeerScreen: `beerpassport:///beer?id=<id>` (triple slash).
 *
 * Screen names and parameter names match AuthenticatedStackParamList in
 * app/navigationTypes.ts; routes were NOT renamed in P0.5, only unified.
 */

export const LINK_DOMAIN = "web.beer-passport.com";
export const LINK_SCHEME = "beerpassport";

export type DeepLinkDestination =
  | { screen: "Beer"; params: { beer_id: number }; key: string }
  | { screen: "Collection"; params: { collection_id: number }; key: string }
  | { screen: "Brewery"; params: { brewery_id: number }; key: string }
  | { screen: "Category"; params: { cat_id: number }; key: string }
  | { screen: "FriendProfile"; params: { friend_id: number }; key: string }
  | { screen: "BottomTabNavigator"; params: undefined; key: string };

export type IdScreen =
  "Beer" | "Collection" | "Brewery" | "Category" | "FriendProfile";

export type IdParamName =
  "beer_id" | "collection_id" | "brewery_id" | "cat_id" | "friend_id";

export interface IdRoute {
  screen: IdScreen;
  paramName: IdParamName;
  /** The path segment used when generating canonical links. */
  canonicalSegment: string;
  /** Every accepted first path segment: canonical plus legacy aliases. */
  segments: readonly string[];
}

export const ID_ROUTES: readonly IdRoute[] = [
  {
    screen: "Beer",
    paramName: "beer_id",
    canonicalSegment: "beers",
    segments: ["beers", "beer"],
  },
  {
    screen: "Collection",
    paramName: "collection_id",
    canonicalSegment: "collections",
    segments: ["collections", "collection"],
  },
  {
    screen: "Brewery",
    paramName: "brewery_id",
    canonicalSegment: "breweries",
    segments: ["breweries", "brewery"],
  },
  {
    screen: "Category",
    paramName: "cat_id",
    canonicalSegment: "categories",
    segments: ["categories", "category"],
  },
  {
    screen: "FriendProfile",
    paramName: "friend_id",
    canonicalSegment: "users",
    segments: ["users", "user"],
  },
];

export function findIdRoute(segment: string): IdRoute | null {
  return ID_ROUTES.find((route) => route.segments.includes(segment)) ?? null;
}

/**
 * Entity ID validation, shared by every ID route. IDs in this app are
 * positive integer database keys (see AuthenticatedStackParamList: every ID
 * param is a `number`). A raw value is accepted only when it is:
 *
 * - ASCII digits only (no sign, decimal point, exponent, hex, spaces);
 * - at most 10 digits (rejects absurd/oversized payloads outright);
 * - numerically between 1 and 2147483647 (signed 32-bit range).
 *
 * Leading zeros are accepted and normalized ("007" -> 7): they appear
 * in hand-copied links and carry no ambiguity.
 */
export function parseEntityId(raw: string): number | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 10) {
    return null;
  }
  if (!/^[0-9]+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
    return null;
  }
  return value;
}

export function makeIdDestination(
  route: IdRoute,
  id: number,
): DeepLinkDestination {
  const key = `${route.screen}:${id}`;
  switch (route.screen) {
    case "Beer":
      return { screen: "Beer", params: { beer_id: id }, key };
    case "Collection":
      return { screen: "Collection", params: { collection_id: id }, key };
    case "Brewery":
      return { screen: "Brewery", params: { brewery_id: id }, key };
    case "Category":
      return { screen: "Category", params: { cat_id: id }, key };
    case "FriendProfile":
      return { screen: "FriendProfile", params: { friend_id: id }, key };
  }
}

/** The default destination: the signed-in tab shell (Home tab). */
export const HOME_DESTINATION: DeepLinkDestination = {
  screen: "BottomTabNavigator",
  params: undefined,
  key: "BottomTabNavigator",
};

/** The canonical https URL for a destination (docs, tests, sharing). */
export function canonicalUrlFor(destination: DeepLinkDestination): string {
  if (destination.screen === "BottomTabNavigator") {
    return `https://${LINK_DOMAIN}/`;
  }
  const route = ID_ROUTES.find((r) => r.screen === destination.screen);
  if (!route || !destination.params) return `https://${LINK_DOMAIN}/`;
  const id = Object.values(destination.params)[0];
  return `https://${LINK_DOMAIN}/${route.canonicalSegment}/${id}`;
}
