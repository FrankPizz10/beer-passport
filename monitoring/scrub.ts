/**
 * PII / secret scrubbing for error monitoring (P0.6).
 *
 * Everything the monitoring layer sends off-device passes through this
 * module first — twice, by design:
 *
 * 1. The reporter (`monitoring/reporter.ts`) scrubs every context
 *    value and message it builds into a normalized event.
 * 2. The Sentry transport installs these same functions as the SDK's
 *    `beforeSend` / `beforeBreadcrumb` hooks, so data the SDK collects
 *    on its own (request details, breadcrumbs, exception values,
 *    contexts) is scrubbed with identical rules before transmission.
 *
 * Rules:
 * - Keys that can hold credentials, tokens, personal data, or payloads
 *   (authorization, token, password, email, uid, body, …) have their
 *   values replaced with "[Filtered]" wherever they appear, at any
 *   depth.
 * - Strings are pattern-scrubbed: email addresses, `Bearer …` values,
 *   JWTs, and sensitive `key=value` pairs are redacted, and URLs lose
 *   their query string and fragment (query strings are where ids and
 *   tokens travel).
 * - Sentry events additionally lose the whole `user` object (the app
 *   never attaches user context; this is the backstop) and the request
 *   body/headers/cookies; only a query-stripped URL survives.
 *
 * This module is pure and dependency-free so the rules are headlessly
 * testable (`scripts/test-monitoring.mjs`).
 */
import type { ReportContext, SafeContextValue } from "./types";

export const FILTERED = "[Filtered]";

const MAX_DEPTH = 5;
const MAX_KEYS = 50;
const MAX_ARRAY_ITEMS = 20;
const MAX_STRING_LENGTH = 1000;

/** Key names whose values are never safe to send, at any depth. */
const SENSITIVE_KEY_PATTERN =
  /^(.*[_-])?(authorization|auth|token|idtoken|accesstoken|refreshtoken|password|passwd|pwd|secret|apikey|api_key|cookie|set-cookie|credentials?|email|e-mail|uid|userid|user_id|username|user|body|payload|request|response|headers?|dsn|privatekey|private_key)([_-].*)?$/i;

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const SENSITIVE_PAIR_PATTERN =
  /\b(authorization|token|access_token|refresh_token|id_token|api[_-]?key|password|secret|uid|email)=([^&\s"']+)/gi;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key);
}

/** Strips the query string and fragment from an http(s) URL string. */
export function stripUrlQuery(value: string): string {
  if (!/^https?:\/\//i.test(value)) return value;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    // Not a parseable URL; fall back to cutting at the first ? or #.
    const cut = value.search(/[?#]/);
    return cut === -1 ? value : value.slice(0, cut);
  }
}

/** Pattern-scrubs one string value. */
export function scrubString(value: string): string {
  let out = value;
  out = out.replace(BEARER_PATTERN, "Bearer [Filtered]");
  out = out.replace(JWT_PATTERN, FILTERED);
  out = out.replace(EMAIL_PATTERN, FILTERED);
  out = out.replace(
    SENSITIVE_PAIR_PATTERN,
    (_match, key: string) => `${key}=${FILTERED}`,
  );
  out = stripUrlQuery(out);
  if (out.length > MAX_STRING_LENGTH) {
    out = `${out.slice(0, MAX_STRING_LENGTH)}…`;
  }
  return out;
}

/**
 * Recursively scrubs an arbitrary value. Sensitive keys are filtered,
 * strings are pattern-scrubbed, and the result is bounded in depth,
 * breadth, and string length so a pathological payload cannot bloat
 * (or crash) an error event.
 */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return scrubString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= MAX_DEPTH) return "[Truncated]";
  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => scrubValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [key, entry] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (count >= MAX_KEYS) break;
      count += 1;
      out[key] = isSensitiveKey(key)
        ? FILTERED
        : scrubValue(entry, depth + 1);
    }
    return out;
  }
  // Functions, symbols, bigints, etc. are not event data.
  return undefined;
}

/**
 * Scrubs a flat report context: keys with sensitive names are dropped
 * outright (the reporter only attaches allowlisted operational fields,
 * so a sensitive key here is a programming error, not data), string
 * values are pattern-scrubbed, and `undefined` entries are removed.
 */
export function scrubContext(
  context: ReportContext,
): Record<string, SafeContextValue> {
  const out: Record<string, SafeContextValue> = {};
  for (const [key, value] of Object.entries(context)) {
    if (value === undefined) continue;
    if (isSensitiveKey(key)) continue;
    out[key] = typeof value === "string" ? scrubString(value) : value;
  }
  return out;
}

// ---------- Sentry-shaped events (structural; no SDK types imported) ----------

export interface SentryBreadcrumbLike {
  message?: string;
  category?: string;
  level?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SentryEventLike {
  user?: unknown;
  request?: {
    url?: string;
    method?: string;
    [key: string]: unknown;
  };
  exception?: {
    values?: { type?: string; value?: string; [key: string]: unknown }[];
  };
  message?: string;
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  breadcrumbs?: SentryBreadcrumbLike[];
  [key: string]: unknown;
}

/** Scrubs one Sentry breadcrumb with the module rules. */
export function scrubSentryBreadcrumb<T extends SentryBreadcrumbLike>(
  breadcrumb: T,
): T {
  const out: Record<string, unknown> = { ...breadcrumb };
  if (typeof out.message === "string") {
    out.message = scrubString(out.message);
  }
  if (out.data !== undefined) {
    out.data = scrubValue(out.data);
  }
  return out as T;
}

/**
 * `beforeSend` scrubber for Sentry events. Removes the user object and
 * request payload material entirely, query-strips URLs, and runs the
 * generic scrubber over exception values, extras, tags, contexts, and
 * breadcrumbs. Stack traces are kept: they contain code locations, not
 * user data, and they are the point of error monitoring. (They are
 * never shown to users; the error boundary's fallback UI is separate.)
 */
export function scrubSentryEvent<T extends SentryEventLike>(event: T): T {
  const out: Record<string, unknown> = { ...event };

  // The app never attaches user context; remove it unconditionally.
  delete out.user;

  if (out.request && typeof out.request === "object") {
    const request: Record<string, unknown> = {};
    const raw = out.request as Record<string, unknown>;
    if (typeof raw.url === "string") {
      request.url = stripUrlQuery(raw.url);
    }
    if (typeof raw.method === "string") {
      request.method = raw.method;
    }
    // headers, cookies, query_string, and data (the request body) are
    // dropped: they are where tokens and payloads live.
    out.request = request;
  }

  const exception = out.exception as SentryEventLike["exception"];
  if (exception?.values) {
    out.exception = {
      ...exception,
      values: exception.values.map((entry) => ({
        ...entry,
        value:
          typeof entry.value === "string"
            ? scrubString(entry.value)
            : entry.value,
      })),
    };
  }

  if (typeof out.message === "string") {
    out.message = scrubString(out.message);
  }
  if (out.extra !== undefined) {
    out.extra = scrubValue(out.extra);
  }
  if (out.tags !== undefined) {
    out.tags = scrubValue(out.tags);
  }
  if (out.contexts !== undefined) {
    out.contexts = scrubValue(out.contexts);
  }
  if (Array.isArray(out.breadcrumbs)) {
    out.breadcrumbs = out.breadcrumbs.map((crumb) =>
      scrubSentryBreadcrumb(crumb),
    );
  }

  return out as T;
}
