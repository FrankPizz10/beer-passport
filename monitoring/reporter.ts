/**
 * The reporting core (P0.6): the one place app code reports
 * operational errors and telemetry events.
 *
 * Callers use the small API on `Reporter` (wired as the `monitoring`
 * singleton in `monitoring/index.ts`):
 *
 * - `reportError(error, context)` — an unexpected failure. Context is
 *   limited to safe operational fields and is scrubbed regardless.
 * - `reportApiError(error, { finalAttempt, source, method, route })` —
 *   an API-layer failure; the classification table
 *   (`monitoring/classify.ts`) decides whether it becomes an event at
 *   all, and only allowlisted fields (kind, status, route template,
 *   method) are attached — never bodies, headers, or concrete ids.
 * - `reportEvent(name, context)` — a named telemetry event (version
 *   gate outcomes are the first consumer).
 * - `addBreadcrumb(...)` — context for future error events.
 *
 * Guarantees:
 * - Reporting NEVER throws. A monitoring failure must not become an
 *   app failure.
 * - With no transport attached (monitoring disabled, or the transport
 *   still initializing), events are buffered briefly (bounded) and
 *   delivered when a transport attaches; overflow is dropped, never
 *   queued forever.
 * - Identical failures inside a short dedupe window are reported
 *   once. One logical failure can surface at several layers (the API
 *   client's hook, then TanStack Query's final-failure callback after
 *   retries); the window collapses those into a single event.
 */
import { ApiError } from "../api/errors";
import { classifyApiError, toRouteTemplate } from "./classify";
import { scrubContext, scrubString } from "./scrub";
import type {
  MonitoringBreadcrumb,
  MonitoringEvent,
  MonitoringTransport,
  ReportContext,
} from "./types";

export const DEFAULT_DEDUPE_WINDOW_MS = 10_000;
const MAX_BUFFERED_EVENTS = 20;

/** Small non-cryptographic hash for grouping fingerprints. */
function hashString(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

function errorName(error: unknown): string {
  if (error instanceof Error && error.name) return error.name;
  return "UnknownError";
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "A non-Error value was thrown";
}

export interface ReporterOptions {
  /** Base context attached to every event (platform, app version…). */
  baseContext?: () => ReportContext;
  /** Clock override for tests. */
  now?: () => number;
  /** Dedupe window override for tests. */
  dedupeWindowMs?: number;
}

export class Reporter {
  private transport: MonitoringTransport | null = null;
  private readonly buffered: MonitoringEvent[] = [];
  private readonly lastReportedAt = new Map<string, number>();
  /** Carries the sanitized API request coordinates from the per-request
   * hook to TanStack Query's final-failure callback for the same error. */
  private readonly apiRequestContext = new WeakMap<
    ApiError,
    { method?: string; route?: string }
  >();
  private readonly baseContext?: () => ReportContext;
  private readonly now: () => number;
  private readonly dedupeWindowMs: number;

  constructor(options: ReporterOptions = {}) {
    this.baseContext = options.baseContext;
    this.now = options.now ?? (() => Date.now());
    this.dedupeWindowMs = options.dedupeWindowMs ?? DEFAULT_DEDUPE_WINDOW_MS;
  }

  /**
   * Attaches (or replaces) the transport and flushes buffered events.
   * Called once by `monitoring/index.ts` when initialization resolves.
   */
  attachTransport(transport: MonitoringTransport | null): void {
    this.transport = transport;
    if (transport === null) return;
    const pending = this.buffered.splice(0, this.buffered.length);
    for (const event of pending) {
      this.deliver(event);
    }
  }

  /** Whether a real transport is attached (false = buffering/dropping). */
  get hasTransport(): boolean {
    return this.transport !== null;
  }

  reportError(error: unknown, context: ReportContext = {}): void {
    const message = scrubString(errorMessage(error));
    const name = errorName(error);
    this.emit({
      type: "error",
      name,
      message,
      level: "error",
      context: this.buildContext(context),
      fingerprint: `error:${name}:${hashString(message)}`,
      originalError: error,
    });
  }

  /**
   * Reports an API-layer failure if the classification table says it
   * is operational. Only allowlisted fields are attached.
   */
  reportApiError(
    error: unknown,
    options: {
      finalAttempt: boolean;
      source: "client" | "query" | "mutation";
      method?: string;
      route?: string;
    },
  ): void {
    const classification = classifyApiError(error, {
      finalAttempt: options.finalAttempt,
    });
    if (classification.decision === "ignore") return;

    const context: ReportContext = {
      source: options.source,
      finalAttempt: options.finalAttempt,
    };
    let fingerprint: string;
    if (error instanceof ApiError) {
      const previousRequestContext = this.apiRequestContext.get(error);
      const method = options.method ?? previousRequestContext?.method;
      const route = options.route ?? previousRequestContext?.route;
      this.apiRequestContext.set(error, { method, route });
      context.errorKind = error.kind;
      if (error.status !== undefined) context.status = error.status;
      if (method) context.method = method;
      if (route) {
        context.route = toRouteTemplate(route);
      }
      fingerprint = [
        "api",
        error.kind,
        error.status ?? "-",
        context.route ?? "-",
      ].join(":");
    } else {
      context.errorKind = "non-api-error";
      fingerprint = `api:non-api:${hashString(scrubString(errorMessage(error)))}`;
    }

    this.emit({
      type: "error",
      name: "ApiError",
      message: scrubString(errorMessage(error)),
      level: classification.level,
      context: this.buildContext(context),
      fingerprint,
      originalError: error,
    });
  }

  /** A named telemetry event with scrubbed, scalar-only context. */
  reportEvent(name: string, context: ReportContext = {}): void {
    this.emit({
      type: "event",
      name,
      level: "info",
      context: this.buildContext(context),
      fingerprint: `event:${name}`,
    });
  }

  addBreadcrumb(breadcrumb: MonitoringBreadcrumb): void {
    if (this.transport === null) return;
    try {
      this.transport.addBreadcrumb({
        ...breadcrumb,
        message: scrubString(breadcrumb.message),
        data: breadcrumb.data ? scrubContext(breadcrumb.data) : undefined,
      });
    } catch {
      // Reporting must never throw.
    }
  }

  private buildContext(
    context: ReportContext,
  ): Record<string, string | number | boolean | null> {
    let base: ReportContext = {};
    try {
      base = this.baseContext?.() ?? {};
    } catch {
      base = {};
    }
    return scrubContext({ ...base, ...context });
  }

  private emit(event: MonitoringEvent): void {
    const now = this.now();
    const last = this.lastReportedAt.get(event.fingerprint);
    if (last !== undefined && now - last < this.dedupeWindowMs) {
      return;
    }
    this.lastReportedAt.set(event.fingerprint, now);
    if (this.transport === null) {
      this.buffered.push(event);
      if (this.buffered.length > MAX_BUFFERED_EVENTS) {
        this.buffered.splice(0, this.buffered.length - MAX_BUFFERED_EVENTS);
      }
      return;
    }
    this.deliver(event);
  }

  private deliver(event: MonitoringEvent): void {
    if (this.transport === null) return;
    try {
      this.transport.captureEvent(event);
    } catch {
      // Reporting must never throw.
    }
  }
}
