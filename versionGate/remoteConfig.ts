/**
 * Remote Config adapter for the version gate (P0.3a).
 *
 * Why @react-native-firebase/remote-config and not the Firebase JS
 * SDK's `firebase/remote-config`: the JS SDK module is not usable in
 * React Native. Its storage layer opens IndexedDB
 * (`indexedDB.open(DB_NAME, DB_VERSION)` in @firebase/remote-config's
 * dist), and React Native has no IndexedDB, so the module cannot
 * persist or activate fetched config on device. Hub §14.4 anticipates
 * exactly this: "Verify React Native support; use compatible native
 * integration if needed." The native integration is this package. It
 * talks to the SAME Firebase project; the JS SDK keeps owning Auth
 * (Models/firebase.tsx is untouched), so the existing Firebase Auth
 * identity and UID mapping are preserved.
 *
 * Native prerequisite (owner setup, see docs/version-gate.md): the
 * @react-native-firebase/app config plugin is registered in app.json
 * and expects the project's google-services.json (Android) and
 * GoogleService-Info.plist (iOS) at prebuild time. Until a build
 * includes the native module, every call here fails — and the gate
 * fails open to the bundled defaults, so the app behaves exactly as
 * before. This module is therefore only ever loaded dynamically by
 * the gate provider, never imported at app startup.
 */
import { Platform } from "react-native";
import * as Application from "expo-application";
import {
  fetchAndActivate,
  getRemoteConfig,
  getString,
  type RemoteConfig,
} from "@react-native-firebase/remote-config";
import { REMOTE_CONFIG_DEFAULTS, type GatePlatform } from "./policy";
import type { RemoteConfigSource } from "./fetchPolicy";

/**
 * How often Remote Config may refetch from the network. Rechecks
 * inside this window re-evaluate the last activated values against
 * the (possibly just-updated) installed version, which is what makes
 * "return from the store after updating" work without a cold restart.
 */
export const MINIMUM_FETCH_INTERVAL_MS = 3_600_000; // 1 hour

let configured: RemoteConfig | null = null;

function remoteConfig(): RemoteConfig {
  if (configured === null) {
    const rc = getRemoteConfig();
    rc.settings = {
      minimumFetchIntervalMillis: MINIMUM_FETCH_INTERVAL_MS,
      fetchTimeoutMillis: 60_000,
    };
    rc.defaultConfig = { ...REMOTE_CONFIG_DEFAULTS };
    configured = rc;
  }
  return configured;
}

/** Builds the policy source consumed by `loadVersionPolicy`. */
export function createRemoteConfigSource(): RemoteConfigSource {
  const rc = remoteConfig();
  return {
    fetchAndActivate: () => fetchAndActivate(rc),
    getString: (key: string) => getString(rc, key),
  };
}

/**
 * The gate applies to the two store platforms. Anywhere else (web),
 * there is no store build to enforce against and the gate stays open.
 */
export function getGatePlatform(): GatePlatform | null {
  return Platform.OS === "ios" || Platform.OS === "android"
    ? Platform.OS
    : null;
}

/**
 * The INSTALLED binary's version, from expo-application. This is the
 * native app version (App Store / Play build), deliberately NOT the
 * EAS Update manifest or runtime version: OTA updates must never move
 * a user into or out of the required-update state (§14.4).
 */
export function getInstalledAppVersion(): string | null {
  return Application.nativeApplicationVersion;
}
