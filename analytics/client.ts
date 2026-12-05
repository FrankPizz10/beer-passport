/**
 * The analytics client (P0.11) — the one fire-and-forget entry point
 * for every analytics event in the app.
 *
 * This module is pure: it imports only the closed taxonomy
 * (`analytics/events.ts`), so the node suite
 * (`npm run test:analytics`) exercises it headlessly. It never
 * imports a vendor SDK, React Native, or app config; the app wiring
 * (`analytics/index.ts`) attaches the real transport and decides
 * when the client is enabled.
 *
 * Guarantees (mirroring `monitoring/reporter.ts`):
 * - Logging NEVER throws and NEVER blocks the caller. Auth,
 *   navigation, and API behavior never wait on analytics: every
 *   call returns immediately, and a transport failure is swallowed.
 * - Events are scrubbed before they reach a transport
 *   (`scrubEvent`): unknown events, unknown parameters, and
 *   disallowed values are dropped, and a malformed call logs
 *   nothing.
 * - The client starts DISABLED. It only becomes enabled when
 *   `initAnalytics()` (app wiring) resolves the enabled policy and
 *   attaches a transport. Until then every call is a no-op — which
 *   is also what Jest render tests observe, since they never run
 *   initialization.
 * - Screen views dedupe: consecutive `logScreen` calls with the
 *   same screen name log once. Navigation between two different
 *   screens logs again; returning to a previous screen logs again.
 */
import {
  isAnalyticsScreenName,
  scrubEvent,
  type AnalyticsParams,
} from "./events";

/**
 * A destination for scrubbed analytics events. Implementations must
 * not throw: a broken transport can never be allowed to break the
 * app. The client guards every call anyway.
 */
export interface AnalyticsTransport {
  /** Logs a scrubbed non-screen event. */
  logEvent(name: string, params: AnalyticsParams): void;
  /** Logs a `screen_view` for the given allowlisted screen name. */
  logScreenView(screenName: string): void;
  /** Turns native collection on/off (the kill-switch / consent seam). */
  setCollectionEnabled(enabled: boolean): void;
}

export interface AnalyticsClientOptions {
  /** Transport to deliver to; null until the wiring attaches one. */
  transport?: AnalyticsTransport | null;
  /** Whether logging is active. Defaults to false (disabled). */
  enabled?: boolean;
}

export class AnalyticsClient {
  private transport: AnalyticsTransport | null;
  private enabled: boolean;
  private lastScreenName: string | null = null;

  constructor(options: AnalyticsClientOptions = {}) {
    this.transport = options.transport ?? null;
    this.enabled = options.enabled ?? false;
  }

  /** Attaches (or replaces) the transport. Does not change enabled. */
  attachTransport(transport: AnalyticsTransport | null): void {
    this.transport = transport;
  }

  /** Whether logging is currently active. */
  get isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Enables or disables logging. Disabling also tells the transport
   * to stop native collection; enabling re-arms it and clears the
   * screen dedupe so the current screen is logged again.
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.lastScreenName = null;
    }
    try {
      this.transport?.setCollectionEnabled(enabled);
    } catch {
      // Analytics must never throw.
    }
  }

  /**
   * Logs a taxonomy event on success paths only — callers log after
   * the underlying action succeeded, never on failure. Returns true
   * when the event reached the transport. Never throws.
   */
  log(name: string, params?: unknown): boolean {
    try {
      if (!this.enabled || this.transport === null) return false;
      const scrubbed = scrubEvent(name, params);
      if (scrubbed === null) return false;
      try {
        this.transport.logEvent(scrubbed.name, scrubbed.params);
      } catch {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Logs a `screen_view` for an allowlisted screen name. Consecutive
   * calls with the same name log once. Unknown names log nothing.
   * Returns true when the event reached the transport. Never throws.
   */
  logScreen(name: string): boolean {
    try {
      if (!this.enabled || this.transport === null) return false;
      if (!isAnalyticsScreenName(name)) return false;
      if (name === this.lastScreenName) return false;
      this.lastScreenName = name;
      try {
        this.transport.logScreenView(name);
      } catch {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
}
