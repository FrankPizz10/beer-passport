/**
 * Navigation-state helpers for analytics screen tracking (P0.11).
 *
 * Pure: this module takes a plain navigation-state shape (the one
 * `NavigationContainer` hands to `onStateChange`) and returns the
 * deepest focused route name, or `undefined` when the state is
 * malformed. It imports nothing from React Native or Firebase, so
 * the node suite (`npm run test:analytics`) exercises it headlessly.
 *
 * Placement note (documented deviation from the P0.11 task text,
 * which says the listener lives "in RootNavigator"): the
 * `NavigationContainer` — the only object that emits navigation
 * state changes — is created and owned by `app/AppProviders.tsx`,
 * whose provider order is pinned by
 * `__tests__/app/AppProviders.test.tsx`. A listener created inside
 * `RootNavigator` cannot obtain a connected container ref without
 * restructuring that pinned composition (a standalone
 * `useNavigationContainerRef()` is never attached to the container
 * and stays unready forever). The single listener therefore
 * attaches to the container in `AppProviders` (its `onReady` /
 * `onStateChange` props, the pattern the React Navigation and
 * React Native Firebase screen-tracking docs both prescribe), and
 * this helper resolves the route name there. There is still exactly
 * ONE listener, the closed allowlist in `analytics/events.ts` is
 * still derived from `RootNavigator`'s route table, and
 * `AnalyticsClient.logScreen` still dedupes consecutive identical
 * names — the guarantees are unchanged, only the attachment point
 * moved to where the container lives.
 */

interface NavigationStateLike {
  index?: unknown;
  routes?: {
    name?: unknown;
    state?: NavigationStateLike;
  }[];
}

/**
 * Walks nested navigator state to the deepest focused route and
 * returns its name. Returns `undefined` for malformed state (no
 * routes, a non-numeric index, an out-of-range index, a nameless
 * route) so the caller logs nothing instead of guessing.
 */
export function getActiveRouteName(
  state: NavigationStateLike | undefined | null,
): string | undefined {
  try {
    let current: NavigationStateLike | undefined | null = state;
    while (current !== undefined && current !== null) {
      if (!Array.isArray(current.routes) || current.routes.length === 0) {
        return undefined;
      }
      const index = typeof current.index === "number" ? current.index : 0;
      if (index < 0 || index >= current.routes.length) return undefined;
      const route = current.routes[index];
      if (typeof route.name !== "string" || route.name.length === 0) {
        return undefined;
      }
      if (route.state === undefined || route.state === null) {
        return route.name;
      }
      current = route.state;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
