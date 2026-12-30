/**
 * Analytics event taxonomy (P0.11) — the closed, allowlisted set of
 * events this app may ever log to Firebase Analytics.
 *
 * This module is pure: it imports nothing from React Native or
 * Firebase, so the node suite (`npm run test:analytics`) exercises
 * it headlessly. It is the ONLY place event names and parameter
 * shapes are defined; callers pass a name and a params object and
 * `scrubEvent` decides what (if anything) may leave the device.
 *
 * Privacy rules enforced here, by construction:
 * - Closed event allowlist: an unknown event name logs nothing.
 * - Closed per-event parameter schemas: only the parameters listed
 *   for that event, with only the value shapes listed, are kept.
 *   Unknown parameters are dropped, never forwarded.
 * - Parameter values are closed enums, booleans, or finite numbers
 *   ONLY. There is no free-text parameter anywhere in the taxonomy,
 *   so a query string, a beer/brewery/collection name, an email, a
 *   UID, a token, or a raw error can never be a parameter value —
 *   the schema has nowhere to put it.
 * - String values are additionally rejected when they look like an
 *   identifier or secret (email address, JWT, `Bearer …` token),
 *   as defense in depth.
 * - `scrubEvent` never throws: any unexpected input drops the event.
 *
 * Deliberately NOT in this module (and never to be added without an
 * owner decision recorded in docs/analytics.md): `setUserId`, user
 * properties, advertising-ID collection, and any parameter carrying
 * identity, free text, location, or payloads.
 */

/** A value that may appear in an analytics event parameter. */
export type AnalyticsParamValue = string | number | boolean;

/** The scrubbed, transport-ready parameter map for one event. */
export type AnalyticsParams = Record<string, AnalyticsParamValue>;

/** The route names a `screen_view` may carry. These are the screens
 * in the stack route table (`app/RootNavigator.tsx`) plus the tab
 * routes (`features/home/BottomTabNavigator.tsx`); `getCurrentRoute`
 * returns the deepest focused route, so the stack container
 * (`BottomTabNavigator`) itself is not a screen name. A route name
 * outside this list logs nothing. */
export const ANALYTICS_SCREEN_NAMES = [
  "Login",
  "CreateNewAccount",
  "CompleteProfile",
  "Category",
  "Beer",
  "Brewery",
  "YourBeers",
  "YourBadges",
  "Collection",
  "Friends",
  "SearchUsers",
  "FriendProfile",
  "Profile",
  "AllCollections",
  "Account",
  "EditProfile",
  "Home",
  "SearchBeers",
  "Notifications",
] as const;

export type AnalyticsScreenName = (typeof ANALYTICS_SCREEN_NAMES)[number];

/** Sign-in / sign-up method. The method only — never the account. */
export const ANALYTICS_AUTH_METHODS = ["password", "google", "apple"] as const;

/** Where a beer log/unlog happened. Only the Beer screen logs today;
 * `search` and `collection` are reserved for future call sites. */
export const ANALYTICS_BEER_LOG_SOURCES = [
  "beer_screen",
  "search",
  "collection",
] as const;

/** What the user shared. Only beer sharing exists today; `collection`
 * is reserved for a future share action. */
export const ANALYTICS_SHARE_TARGETS = ["beer", "collection"] as const;

type ParamRule =
  | { kind: "enum"; values: readonly string[] }
  | { kind: "boolean" }
  | { kind: "number" };

/**
 * The full taxonomy: every event the app may log, and the exact
 * parameters each one accepts. An event with an empty schema takes
 * no parameters at all. See docs/analytics.md for the inventory
 * table (what each event means, where it is logged, what it must
 * never carry).
 */
export const ANALYTICS_EVENT_SCHEMAS = {
  screen_view: {
    screen_name: { kind: "enum", values: ANALYTICS_SCREEN_NAMES },
  },
  login: { method: { kind: "enum", values: ANALYTICS_AUTH_METHODS } },
  sign_up: { method: { kind: "enum", values: ANALYTICS_AUTH_METHODS } },
  profile_completed: {},
  beer_logged: {
    source: { kind: "enum", values: ANALYTICS_BEER_LOG_SOURCES },
  },
  beer_unlogged: {
    source: { kind: "enum", values: ANALYTICS_BEER_LOG_SOURCES },
  },
  collection_created: {},
  friend_request_sent: {},
  search_performed: {},
  share_opened: {
    target: { kind: "enum", values: ANALYTICS_SHARE_TARGETS },
  },
  version_gate_blocked: {},
  version_gate_dismissed: {},
} as const satisfies Record<string, Record<string, ParamRule>>;

export type AnalyticsEventName = keyof typeof ANALYTICS_EVENT_SCHEMAS;

export const ANALYTICS_EVENT_NAMES = Object.keys(
  ANALYTICS_EVENT_SCHEMAS,
) as AnalyticsEventName[];

export function isAnalyticsEventName(name: string): name is AnalyticsEventName {
  return Object.prototype.hasOwnProperty.call(ANALYTICS_EVENT_SCHEMAS, name);
}

export function isAnalyticsScreenName(
  name: string,
): name is AnalyticsScreenName {
  return (ANALYTICS_SCREEN_NAMES as readonly string[]).includes(name);
}

/** Firebase/GA4 caps an event parameter value at 100 characters. */
const MAX_PARAM_VALUE_LENGTH = 100;

/** Second-layer tripwires: a value shaped like identity or a secret
 * is rejected even if it somehow matched a schema rule. Legitimate
 * values in this taxonomy are short closed-enum words, so these
 * patterns never match one. */
const EMAIL_LIKE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const JWT_LIKE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function looksSensitive(value: string): boolean {
  return (
    EMAIL_LIKE.test(value) ||
    JWT_LIKE.test(value) ||
    value.toLowerCase().startsWith("bearer ") ||
    value.includes("://")
  );
}

function isValidValue(
  rule: ParamRule,
  value: unknown,
): value is AnalyticsParamValue {
  switch (rule.kind) {
    case "enum":
      return (
        typeof value === "string" &&
        value.length > 0 &&
        value.length <= MAX_PARAM_VALUE_LENGTH &&
        (rule.values as readonly string[]).includes(value) &&
        !looksSensitive(value)
      );
    case "boolean":
      return typeof value === "boolean";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    default:
      return false;
  }
}

export interface ScrubbedAnalyticsEvent {
  name: AnalyticsEventName;
  params: AnalyticsParams;
}

/**
 * Validates an event name and its parameters against the closed
 * taxonomy. Returns the scrubbed event, or `null` when nothing may
 * be logged: an unknown event name, a non-object params value, or a
 * missing/invalid value for any parameter the event requires. Extra
 * parameters the schema does not list are silently dropped. Never
 * throws.
 */
export function scrubEvent(
  name: string,
  params?: unknown,
): ScrubbedAnalyticsEvent | null {
  try {
    if (!isAnalyticsEventName(name)) return null;
    const schema = ANALYTICS_EVENT_SCHEMAS[name];
    if (params === undefined || params === null) {
      // An event with required parameters and no params object at all
      // cannot be logged truthfully (e.g. `login` without a method).
      return Object.keys(schema).length === 0 ? { name, params: {} } : null;
    }
    if (typeof params !== "object" || Array.isArray(params)) return null;
    const provided = params as Record<string, unknown>;
    const scrubbed: AnalyticsParams = {};
    for (const [key, rule] of Object.entries(schema)) {
      const value = provided[key];
      if (!isValidValue(rule, value)) return null;
      scrubbed[key] = value;
    }
    return { name, params: scrubbed };
  } catch {
    return null;
  }
}
