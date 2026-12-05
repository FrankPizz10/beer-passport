/**
 * App wiring for Firebase Analytics (P0.11).
 *
 * Owns the singleton `AnalyticsClient` and its transport selection:
 *
 * - Kill-switch `EXPO_PUBLIC_ANALYTICS_ENABLED=false` (via
 *   `Constants/env.ts`): analytics is OFF, always. This is the
 *   owner-level off switch and the hook a future consent prompt
 *   would use at runtime (`analytics.setEnabled(false)`).
 * - Explicit `EXPO_PUBLIC_ANALYTICS_ENABLED=true`: analytics is ON
 *   even in a development build. This is the DebugView override:
 *   it is how Frank validates events on a rebuilt dev client,
 *   where collection is otherwise off.
 * - Otherwise (flag absent): collection is ON only in non-dev
 *   builds (preview/production) and OFF in development builds —
 *   development here means EITHER the `__DEV__` bundle flag OR the
 *   `development` EAS environment, so a release build of the
 *   development profile is still off.
 * - Whenever collection is on but the native module cannot load in
 *   this binary, the transport degrades to console (development)
 *   or no-op (preview/production): events are never lost to a
 *   crash, and nothing is sent anywhere the native SDK cannot run.
 *
 * `initAnalytics()` is called once from `index.ts` next to
 * `initMonitoring()`. It never throws and never blocks startup.
 *
 * Why the config import is lazy: this module is imported by
 * screens and providers all over the app, and `Constants/env.ts`
 * throws at module load when the environment is invalid. Reading
 * the config inside `initAnalytics()` (after startup validation
 * has already run) means importing the `analytics` singleton can
 * never throw at load time or break a Jest render test — before
 * initialization runs, the client is simply disabled and every
 * call is a no-op. A config read failure here degrades to the
 * default policy (off in dev, on otherwise) instead of breaking
 * the app.
 *
 * App code imports `analytics` from here — never a vendor SDK, and
 * never the JS SDK's `analytics` export in `auth/firebase.tsx`,
 * which resolves to null in React Native (see
 * `analytics/analyticsTransport.ts`).
 */
import { AnalyticsClient } from "./client";
import type { AnalyticsTransport } from "./client";
import { resolveAnalyticsEnabled } from "./policy";
import {
  createConsoleAnalyticsTransport,
  createNoopAnalyticsTransport,
} from "./transports";

const client = new AnalyticsClient();

let initialization: Promise<void> | null = null;

/** Initializes analytics exactly once. Never throws. */
export function initAnalytics(): Promise<void> {
  if (initialization !== null) return initialization;
  initialization = (async () => {
    try {
      const isDev = typeof __DEV__ !== "undefined" ? __DEV__ : false;
      let envFlag: boolean | undefined;
      let isDevelopmentEnv = false;
      try {
        const { config } = await import("../Constants/env");
        envFlag = config.analyticsEnabled;
        isDevelopmentEnv = config.isDevelopment;
      } catch {
        // Config unreadable: fall through to the default policy
        // (off in a dev bundle, on otherwise) rather than failing.
      }
      const enabled = resolveAnalyticsEnabled({
        isDev,
        isDevelopmentEnv,
        envFlag,
      });
      if (!enabled) {
        client.attachTransport(createNoopAnalyticsTransport());
        client.setEnabled(false);
        return;
      }
      let transport: AnalyticsTransport | null = null;
      try {
        const { createAnalyticsTransport } =
          await import("./analyticsTransport");
        transport = await createAnalyticsTransport();
      } catch {
        transport = null;
      }
      client.attachTransport(
        transport ??
          (isDev || isDevelopmentEnv
            ? createConsoleAnalyticsTransport()
            : createNoopAnalyticsTransport()),
      );
      client.setEnabled(true);
    } catch {
      // Analytics must never break startup.
      try {
        client.attachTransport(createNoopAnalyticsTransport());
        client.setEnabled(false);
      } catch {
        // The client guards its own calls; nothing more to do.
      }
    }
  })();
  return initialization;
}

/**
 * The app-wide analytics API. Safe to call before init finishes
 * and safe to call anywhere: before initialization the client is
 * disabled, so calls are no-ops that return false and never throw.
 * Callers log only on success paths — a failed action logs nothing.
 */
export const analytics = {
  log(name: string, params?: unknown): boolean {
    return client.log(name, params);
  },
  logScreen(name: string): boolean {
    return client.logScreen(name);
  },
  /** Runtime on/off seam (the future consent prompt's hook). */
  setEnabled(enabled: boolean): void {
    client.setEnabled(enabled);
  },
  get isEnabled(): boolean {
    return client.isEnabled;
  },
};

/** Test/debug access to the underlying client. */
export function getAnalyticsClient(): AnalyticsClient {
  return client;
}
