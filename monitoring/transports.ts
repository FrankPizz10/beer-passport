/**
 * Built-in monitoring transports (P0.6).
 *
 * - The no-op transport is what "monitoring disabled" means: events
 *   are accepted and dropped. The app behaves exactly as it did before
 *   P0.6.
 * - The console transport exists for development builds only: it makes
 *   the reporting layer observable while developing (and in the
 *   headless test suites) without sending anything off-device. It logs
 *   the normalized, scrubbed event — never the original error object,
 *   whose properties are not guaranteed scrubbed.
 */
import type { MonitoringTransport } from "./types";

/** Accepts everything, sends nothing. */
export function createNoopTransport(): MonitoringTransport {
  return {
    captureEvent() {
      // Intentionally empty.
    },
    addBreadcrumb() {
      // Intentionally empty.
    },
  };
}

/** Development-only transport that logs scrubbed events to the console. */
export function createConsoleTransport(
  log: (message: string) => void = (message) => console.warn(message),
): MonitoringTransport {
  return {
    captureEvent(event) {
      log(
        `[monitoring] ${event.type} ${event.name} ` +
          `${event.message ?? ""} ${JSON.stringify(event.context)}`,
      );
    },
    addBreadcrumb(breadcrumb) {
      log(
        `[monitoring] breadcrumb ${breadcrumb.category}: ${breadcrumb.message}`,
      );
    },
  };
}
