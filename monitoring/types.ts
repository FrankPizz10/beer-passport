/**
 * Shared types for the error-monitoring and recovery layer (P0.6).
 *
 * The layer is deliberately transport-agnostic: the pure core
 * (`monitoring/reporter.ts`, `monitoring/scrub.ts`,
 * `monitoring/classify.ts`) builds normalized, already-scrubbed events
 * and hands them to a `MonitoringTransport`. Today the only transports
 * are a no-op, a development console transport, and Sentry
 * (`monitoring/sentryTransport.ts`). Nothing outside `monitoring/`
 * imports a monitoring vendor SDK.
 *
 * Privacy contract for everything in this module: an event may carry
 * only safe operational fields (error kind, HTTP status, route
 * template, platform, app version, gate outcome, failure class). It
 * must NEVER carry credentials, auth tokens, email addresses, Firebase
 * UIDs or other user identifiers, request/response bodies, or URLs
 * with query strings. `monitoring/scrub.ts` enforces this on every
 * value that leaves through a transport, and the classification in
 * `monitoring/classify.ts` keeps expected user/domain states from
 * becoming error events at all.
 */

/** A context value that is safe to attach to an event after scrubbing. */
export type SafeContextValue = string | number | boolean | null;

/** Flat, scalar-only event context. Nested data is not supported by design. */
export type ReportContext = Record<string, SafeContextValue | undefined>;

export type MonitoringEventType = "error" | "event";

export interface MonitoringEvent {
  type: MonitoringEventType;
  /** Error name (for errors) or the telemetry event name. */
  name: string;
  /** Scrubbed human-readable message, when one exists. */
  message?: string;
  level: "fatal" | "error" | "warning" | "info";
  /** Scrubbed, allowlist-shaped operational context. */
  context: Record<string, SafeContextValue>;
  /**
   * Stable grouping key. Two failures with the same fingerprint are
   * the same operational problem; the reporter also uses it for its
   * short-window dedupe.
   */
  fingerprint: string;
  /**
   * The original thrown value, for transports that can use it (Sentry
   * captures the real stack). Never serialized by the core and never
   * sent anywhere except through the transport's own scrubbing hooks.
   */
  originalError?: unknown;
}

export interface MonitoringBreadcrumb {
  category: string;
  message: string;
  level?: "info" | "warning" | "error";
  data?: Record<string, SafeContextValue>;
}

/**
 * A destination for normalized monitoring events. Implementations must
 * not throw: a broken transport can never be allowed to break the app.
 */
export interface MonitoringTransport {
  captureEvent(event: MonitoringEvent): void;
  addBreadcrumb(breadcrumb: MonitoringBreadcrumb): void;
}
