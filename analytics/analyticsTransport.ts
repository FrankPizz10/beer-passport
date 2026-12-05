/**
 * Firebase Analytics transport (P0.11) — the only module that imports
 * `@react-native-firebase/analytics`.
 *
 * Fit evaluation (see docs/analytics.md for the full record):
 * `@react-native-firebase/analytics` 27.2.0 matches the installed
 * `@react-native-firebase/app` 27.2.0 (installed with
 * `npx expo install`, so the version is aligned by Expo's own
 * tooling; `npx expo install --check` verifies it). The Firebase JS
 * SDK's own analytics module is NOT usable here: like Remote Config
 * (P0.3a), it needs IndexedDB, which React Native does not have —
 * `isSupported()` in the JS SDK resolves false on device, which is
 * why the pre-existing `analytics` export in `auth/firebase.tsx`
 * resolves to null and is left untouched. The native module talks
 * to the SAME `beerpassport-b31d8` Firebase project through the
 * `google-services.json` / `GoogleService-Info.plist` files the
 * `@react-native-firebase/app` config plugin already consumes; no
 * Firebase console value was changed for this PR.
 *
 * Loading discipline mirrors the monitoring transport and the
 * version gate's Remote Config adapter: the SDK is imported
 * dynamically and every step is guarded, so a binary built without
 * the native module, or any SDK failure at startup, degrades to
 * "no transport" — the app behaves exactly as it did before P0.11.
 * Only the modular API surface is used (`getAnalytics`, `logEvent`,
 * `logScreenView`, `setAnalyticsCollectionEnabled`). `setUserId`
 * and user properties are never called from anywhere in the app.
 *
 * The transport receives only events the client already scrubbed
 * against the closed taxonomy (`analytics/events.ts`); it performs
 * no additional validation of its own beyond never throwing.
 *
 * Typing note: the SDK is typed here as the minimal structural
 * shape this transport uses, instead of `typeof import(...)`,
 * because the node suite compiles this file as CommonJS (node16)
 * and the package ships ESM types. The shapes below were verified
 * against the installed 27.2.0 declarations
 * (`logScreenView(analytics, ScreenViewParameters)`,
 * `setAnalyticsCollectionEnabled(analytics, enabled)`, and the
 * generic custom-event `logEvent` overload); the app's strict
 * `tsc` still checks this file in full.
 */
import type { AnalyticsTransport } from "./client";
import type { AnalyticsParams } from "./events";

/** Opaque Analytics instance (the default app's). */
type AnalyticsInstance = object;

/** The slice of the modular Analytics API this transport uses. */
interface AnalyticsSdk {
  getAnalytics: () => AnalyticsInstance;
  logEvent: (
    analytics: AnalyticsInstance,
    name: string,
    params?: AnalyticsParams,
  ) => void;
  logScreenView: (
    analytics: AnalyticsInstance,
    params: { screen_name: string },
  ) => Promise<void>;
  setAnalyticsCollectionEnabled: (
    analytics: AnalyticsInstance,
    enabled: boolean,
  ) => Promise<void>;
}

/**
 * Loads the native Analytics module and returns a transport over
 * it, or `null` when the SDK cannot be loaded or initialized in
 * this binary. Never throws.
 */
export async function createAnalyticsTransport(): Promise<AnalyticsTransport | null> {
  let mod: AnalyticsSdk;
  try {
    mod =
      (await import("@react-native-firebase/analytics")) as unknown as AnalyticsSdk;
  } catch {
    return null;
  }

  let instance: AnalyticsInstance;
  try {
    instance = mod.getAnalytics();
  } catch {
    return null;
  }

  return {
    logEvent(name: string, params: AnalyticsParams) {
      try {
        mod.logEvent(instance, name, params);
      } catch {
        // Analytics must never throw.
      }
    },
    logScreenView(screenName: string) {
      try {
        // `logScreenView` logs a `screen_view` event with
        // `screen_name`; no `screen_class` is set, so Analytics
        // falls back to the native view-controller class, which is
        // the same for every JS screen and carries no signal.
        void mod
          .logScreenView(instance, { screen_name: screenName })
          .catch(() => undefined);
      } catch {
        // Analytics must never throw.
      }
    },
    setCollectionEnabled(enabled: boolean) {
      try {
        void mod
          .setAnalyticsCollectionEnabled(instance, enabled)
          .catch(() => undefined);
      } catch {
        // Analytics must never throw.
      }
    },
  };
}
