/**
 * Built-in analytics transports (P0.11).
 *
 * - The no-op transport is what "analytics disabled" means: events
 *   are accepted and dropped. The app behaves exactly as it did
 *   before P0.11.
 * - The console transport exists for development builds only: it
 *   makes the logging layer observable while developing (and in the
 *   headless test suites) without sending anything off-device. It
 *   logs the already-scrubbed event — never the caller's raw params.
 */
import type { AnalyticsTransport } from "./client";
import type { AnalyticsParams } from "./events";

/** Accepts everything, sends nothing. */
export function createNoopAnalyticsTransport(): AnalyticsTransport {
  return {
    logEvent() {
      // Intentionally empty.
    },
    logScreenView() {
      // Intentionally empty.
    },
    setCollectionEnabled() {
      // Intentionally empty.
    },
  };
}

/** Development-only transport that logs scrubbed events to the console. */
export function createConsoleAnalyticsTransport(
  log: (message: string) => void = (message) => console.warn(message),
): AnalyticsTransport {
  return {
    logEvent(name: string, params: AnalyticsParams) {
      log(`[analytics] event ${name} ${JSON.stringify(params)}`);
    },
    logScreenView(screenName: string) {
      log(`[analytics] screen_view ${screenName}`);
    },
    setCollectionEnabled(enabled: boolean) {
      log(`[analytics] collection ${enabled ? "enabled" : "disabled"}`);
    },
  };
}
