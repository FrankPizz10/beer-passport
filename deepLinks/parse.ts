/**
 * Deep-link URL parser (P0.5). Pure and dependency-free: the same code
 * runs in the app and in scripts/test-links.mjs.
 *
 * The parser is hand-rolled rather than built on `Linking.parse` or
 * the WHATWG `URL` class on purpose: the legacy parser trusted
 * whatever `Linking.parse` produced and navigated with a partially
 * validated `parseInt` result, and Hermes' `URL` support is partial.
 * Here NOTHING navigates unless the whole URL parses into a fully
 * validated destination from routes.ts. Every failure is a typed
 * rejection with a reason the provider can surface and tests can pin.
 *
 * Accepted envelope (anything else is rejected):
 * - scheme `beerpassport://` (any number of leading slashes after the
 *   scheme, covering the triple-slash createURL form), or
 * - `https://web.beer-passport.com` exactly: no other host, no
 *   userinfo, no explicit port, no other scheme (plain http included).
 *
 * Path segments are percent-decoded once, then re-checked: a segment
 * that decodes to ".", "..", or anything containing a path separator
 * or control character is unsafe and rejected, never normalized into
 * a different destination.
 */
import {
  HOME_DESTINATION,
  LINK_DOMAIN,
  LINK_SCHEME,
  findIdRoute,
  makeIdDestination,
  parseEntityId,
  type DeepLinkDestination,
} from "./routes";

export type DeepLinkRejectionReason =
  /** The URL was empty or whitespace. */
  | "empty"
  /** Not a string, no scheme separator, or over the length cap. */
  | "malformed-url"
  /** A scheme other than beerpassport / https. */
  | "unsupported-scheme"
  /** An https URL for any host but the project domain (or userinfo/port tricks). */
  | "unsupported-host"
  /** A well-formed envelope whose path matches no route. */
  | "unknown-route"
  /** A known ID route with no ID in path or query. */
  | "missing-id"
  /** An ID was present but failed validation, or path and query IDs conflict. */
  | "invalid-id"
  /** Traversal, encoded separators, backslashes, or control characters. */
  | "unsafe-payload";

export interface DeepLinkRejection {
  reason: DeepLinkRejectionReason;
  /** The URL as received (for the notice/logging; never navigated to). */
  url: string;
  detail: string;
}

export type ParseDeepLinkResult =
  | { ok: true; destination: DeepLinkDestination }
  | { ok: false; rejection: DeepLinkRejection };

const MAX_URL_LENGTH = 2048;

function reject(
  url: string,
  reason: DeepLinkRejectionReason,
  detail: string,
): ParseDeepLinkResult {
  return { ok: false, rejection: { reason, url, detail } };
}

function hasUnsafeChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f || value[i] === "\\") return true;
  }
  return false;
}

function decodeSegment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function parseDeepLink(rawUrl: unknown): ParseDeepLinkResult {
  if (typeof rawUrl !== "string") {
    return reject(String(rawUrl), "malformed-url", "URL was not a string");
  }
  const url = rawUrl.trim();
  if (url.length === 0) {
    return reject(rawUrl, "empty", "URL was empty");
  }
  if (url.length > MAX_URL_LENGTH) {
    return reject(rawUrl, "malformed-url", "URL exceeds the length cap");
  }
  if (hasUnsafeChars(url)) {
    return reject(
      rawUrl,
      "unsafe-payload",
      "URL contains control characters or backslashes",
    );
  }

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(url);
  if (schemeMatch === null) {
    return reject(rawUrl, "malformed-url", "URL has no scheme:// prefix");
  }
  const scheme = schemeMatch[1].toLowerCase();
  let rest = url.slice(schemeMatch[0].length);

  if (scheme === "https") {
    const hostEnd = rest.search(/[/?#]/);
    const host = hostEnd === -1 ? rest : rest.slice(0, hostEnd);
    if (host.includes("@")) {
      return reject(rawUrl, "unsupported-host", "URL contains userinfo");
    }
    if (host.includes(":")) {
      return reject(
        rawUrl,
        "unsupported-host",
        "URL contains an explicit port",
      );
    }
    if (host.toLowerCase() !== LINK_DOMAIN) {
      return reject(rawUrl, "unsupported-host", `Host is not ${LINK_DOMAIN}`);
    }
    rest = hostEnd === -1 ? "" : rest.slice(hostEnd);
  } else if (scheme !== LINK_SCHEME) {
    return reject(
      rawUrl,
      "unsupported-scheme",
      `Scheme "${scheme}" is not supported`,
    );
  }

  // The fragment is never part of a destination.
  const fragmentIndex = rest.indexOf("#");
  if (fragmentIndex !== -1) rest = rest.slice(0, fragmentIndex);

  const queryIndex = rest.indexOf("?");
  const rawPath = queryIndex === -1 ? rest : rest.slice(0, queryIndex);
  const rawQuery = queryIndex === -1 ? "" : rest.slice(queryIndex + 1);

  // Query parameters: only "id" is meaningful today. Unknown keys are
  // ignored (share links may carry analytics parameters); a malformed
  // percent escape anywhere makes the whole link malformed.
  const queryIds: string[] = [];
  if (rawQuery.length > 0) {
    for (const pair of rawQuery.split("&")) {
      if (pair.length === 0) continue;
      const eq = pair.indexOf("=");
      const rawKey = eq === -1 ? pair : pair.slice(0, eq);
      const rawValue = eq === -1 ? "" : pair.slice(eq + 1);
      const key = decodeSegment(rawKey);
      const value = decodeSegment(rawValue);
      if (key === null || value === null) {
        return reject(
          rawUrl,
          "malformed-url",
          "Query contains a malformed percent escape",
        );
      }
      if (key === "id") queryIds.push(value);
    }
  }

  // Path segments: empty segments (leading/trailing/double slashes)
  // are structural and dropped; the rest are decoded and re-checked.
  const segments: string[] = [];
  for (const rawSegment of rawPath.split("/")) {
    if (rawSegment.length === 0) continue;
    const segment = decodeSegment(rawSegment);
    if (segment === null) {
      return reject(
        rawUrl,
        "unsafe-payload",
        "Path contains a malformed percent escape",
      );
    }
    if (
      segment === "." ||
      segment === ".." ||
      segment.includes("/") ||
      hasUnsafeChars(segment)
    ) {
      return reject(
        rawUrl,
        "unsafe-payload",
        `Path segment "${segment}" is not safe`,
      );
    }
    segments.push(segment);
  }

  if (segments.length === 0) {
    if (queryIds.length > 0) {
      return reject(rawUrl, "unknown-route", "An id was given without a route");
    }
    return { ok: true, destination: HOME_DESTINATION };
  }

  const route = findIdRoute(segments[0]);
  if (route === null) {
    return reject(rawUrl, "unknown-route", `No route matches "${segments[0]}"`);
  }
  if (segments.length > 2) {
    return reject(
      rawUrl,
      "unknown-route",
      "Path has unexpected extra segments",
    );
  }

  const pathId = segments.length === 2 ? segments[1] : undefined;
  let rawId: string;
  if (pathId !== undefined && queryIds.length > 0) {
    if (queryIds.length !== 1 || queryIds[0] !== pathId) {
      return reject(rawUrl, "invalid-id", "Path and query IDs conflict");
    }
    rawId = pathId;
  } else if (pathId !== undefined) {
    rawId = pathId;
  } else if (queryIds.length === 1) {
    rawId = queryIds[0];
  } else if (queryIds.length > 1) {
    return reject(
      rawUrl,
      "invalid-id",
      "The id query parameter appears more than once",
    );
  } else {
    return reject(
      rawUrl,
      "missing-id",
      `Route "${segments[0]}" requires an id`,
    );
  }

  const id = parseEntityId(rawId);
  if (id === null) {
    return reject(rawUrl, "invalid-id", `"${rawId}" is not a valid entity id`);
  }
  return { ok: true, destination: makeIdDestination(route, id) };
}
