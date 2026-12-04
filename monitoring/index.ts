/**
 * App wiring for the monitoring layer (P0.6).
 *
 * Owns the singleton `Reporter` and its transport selection:
 *
 * - `EXPO_PUBLIC_SENTRY_DSN` set (via `Constants/env.ts`, the only
 *   config source): the Sentry transport
 *   (`monitoring/sentryTransport.ts`). If the SDK cannot load in this
 *   binary, initialization degrades to the no-op transport.
 * - No DSN in a development build: the console transport, so the
 *   reporting layer is observable while developing.
 * - No DSN otherwise: the no-op transport. Monitoring is disabled and
 *   the app behaves exactly as it did before P0.6.
 *
 * `initMonitoring()` is called once from `index.ts` before the root
 * component registers. It never throws and never blocks startup:
 * events reported before initialization finishes are buffered by the
 * reporter (bounded) and delivered when the transport attaches.
 *
 * App code imports `monitoring` from here — never a vendor SDK.
 */
import { Platform } from "react-native";
import * as Application from "expo-application";
import { config } from "../Constants/env";
import { Reporter } from "./reporter";
import { createConsoleTransport, createNoopTransport } from "./transports";
import type { MonitoringBreadcrumb, ReportContext } from "./types";

const reporter = new Reporter({
  baseContext: (): ReportContext => ({
    platform: Platform.OS,
    appVersion: Application.nativeApplicationVersion ?? undefined,
    buildVersion: Application.nativeBuildVersion ?? undefined,
    appEnv: config.appEnv,
  }),
});

let initialization: Promise<void> | null = null;

/** Initializes monitoring exactly once. Never throws. */
export function initMonitoring(): Promise<void> {
  if (initialization !== null) return initialization;
  initialization = (async () => {
    try {
      if (config.sentryDsn) {
        const { createSentryTransport } = await import("./sentryTransport");
        const transport = await createSentryTransport({
          dsn: config.sentryDsn,
          environment: config.appEnv,
        });
        reporter.attachTransport(transport ?? createNoopTransport());
        return;
      }
      reporter.attachTransport(
        config.isDevelopment
          ? createConsoleTransport()
          : createNoopTransport(),
      );
    } catch {
      // Monitoring must never break startup.
      try {
        reporter.attachTransport(createNoopTransport());
      } catch {
        // The reporter guards its own calls; nothing more to do.
      }
    }
  })();
  return initialization;
}

/** The app-wide reporting API. Safe to call before init finishes. */
export const monitoring = {
  reportError(error: unknown, context?: ReportContext): void {
    reporter.reportError(error, context);
  },
  reportApiError(
    error: unknown,
    options: {
      finalAttempt: boolean;
      source: "client" | "query" | "mutation";
      method?: string;
      route?: string;
    },
  ): void {
    reporter.reportApiError(error, options);
  },
  reportEvent(name: string, context?: ReportContext): void {
    reporter.reportEvent(name, context);
  },
  addBreadcrumb(breadcrumb: MonitoringBreadcrumb): void {
    reporter.addBreadcrumb(breadcrumb);
  },
};

/** Test/debug access to the underlying reporter. */
export function getMonitoringReporter(): Reporter {
  return reporter;
}
