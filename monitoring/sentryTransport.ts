/**
 * Sentry transport (P0.6) — the only module that imports
 * `@sentry/react-native`.
 *
 * Fit evaluation (see docs/error-monitoring-and-recovery.md for the
 * full record): Expo SDK 58 pins `@sentry/react-native` ~8.28 in its
 * bundled native modules, and the package was added with
 * `npx expo install @sentry/react-native`, so the version is aligned
 * by Expo's own tooling (`npx expo install --check` verifies it). The
 * `@sentry/react-native` config plugin is registered in app.json
 * without props; organization/project/auth token are supplied at
 * build time through EAS secrets (names documented in the ops doc),
 * never committed.
 *
 * Loading discipline mirrors the version gate's Remote Config adapter
 * (P0.3a): the SDK is imported dynamically and every step is guarded,
 * so a binary built without the native module, or any SDK failure at
 * startup, degrades to "no transport" — the app behaves exactly as it
 * did before P0.6. The DSN comes only from the validated config layer
 * (`Constants/env.ts`, `EXPO_PUBLIC_SENTRY_DSN`); no DSN, no init.
 *
 * Privacy configuration (defense in depth, with `monitoring/scrub.ts`
 * doing the same scrubbing in the reporter before events get here):
 * - `sendDefaultPii: false` and no user context is ever set.
 * - `beforeSend` / `beforeBreadcrumb` run the shared scrubbers over
 *   everything the SDK itself collects.
 * - Error sample rate left at the SDK default of 1.0: error volume in
 *   this app is small and every event is operational signal. There is
 *   NO tracing (`tracesSampleRate: 0`), NO session replay, and NO
 *   profiling — nothing that could capture payloads is enabled.
 * - Auto session tracking stays on: it produces crash-free session
 *   rates (the OTA rollback signal in the ops doc) and carries no
 *   user data with PII sending off.
 */
import { scrubSentryBreadcrumb, scrubSentryEvent } from "./scrub";
import type { SentryBreadcrumbLike, SentryEventLike } from "./scrub";
import type { MonitoringTransport } from "./types";

type SentryModule = typeof import("@sentry/react-native");

export interface SentryTransportOptions {
  dsn: string;
  /** Build environment: development | preview | production. */
  environment: string;
}

function severityLevel(
  level: "fatal" | "error" | "warning" | "info",
): "fatal" | "error" | "warning" | "info" {
  return level;
}

/**
 * Initializes Sentry and returns a transport over it, or `null` when
 * the SDK cannot be loaded or initialized in this binary. Never
 * throws.
 */
export async function createSentryTransport(
  options: SentryTransportOptions,
): Promise<MonitoringTransport | null> {
  let Sentry: SentryModule;
  try {
    Sentry = await import("@sentry/react-native");
  } catch {
    return null;
  }

  try {
    Sentry.init({
      dsn: options.dsn,
      environment: options.environment,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      enableAutoSessionTracking: true,
      maxBreadcrumbs: 50,
      beforeSend: (event) =>
        scrubSentryEvent(
          event as unknown as SentryEventLike,
        ) as unknown as typeof event,
      beforeBreadcrumb: (breadcrumb) =>
        scrubSentryBreadcrumb(
          breadcrumb as unknown as SentryBreadcrumbLike,
        ) as unknown as typeof breadcrumb,
    });
  } catch {
    return null;
  }

  return {
    captureEvent(event) {
      try {
        Sentry.withScope((scope) => {
          scope.setLevel(severityLevel(event.level));
          scope.setFingerprint([event.fingerprint]);
          for (const [key, value] of Object.entries(event.context)) {
            scope.setExtra(key, value);
          }
          if (event.type === "error" && event.originalError !== undefined) {
            Sentry.captureException(event.originalError);
          } else {
            Sentry.captureMessage(
              event.message ? `${event.name}: ${event.message}` : event.name,
            );
          }
        });
      } catch {
        // Reporting must never throw.
      }
    },
    addBreadcrumb(breadcrumb) {
      try {
        Sentry.addBreadcrumb({
          category: breadcrumb.category,
          message: breadcrumb.message,
          level: breadcrumb.level,
          data: breadcrumb.data,
        });
      } catch {
        // Reporting must never throw.
      }
    },
  };
}
