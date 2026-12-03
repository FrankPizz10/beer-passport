/**
 * Client metadata for API requests (P0.3) — plumbing, pending agreement.
 *
 * The frontend planning decision is that the app reports its version with
 * API requests so the server can measure adoption and, later (P0.3a),
 * enforce a minimum-version policy. However, NO header name for that
 * metadata has been agreed with the backend: as of this work the server
 * reads no version/platform/build header (verified against the server
 * routes and auth middleware), and hub decision D5 (versioned routes and
 * a supported/minimum app-version policy) is still a proposal, not a
 * deployed contract (hub `operations/BeerPassport_P0_Implementation.md`
 * §14.2: "TD-6 version policy is proposed, so do not assume it is
 * deployed").
 *
 * So this module collects the metadata from first-party sources and the
 * client accepts it through an injectable provider, but
 * `metadataHeaders()` currently returns NO headers. The moment the
 * backend agrees a name, sending it is a one-line change here — and only
 * here. Do not invent a header name anywhere else.
 */
import { Platform } from "react-native";
import * as Application from "expo-application";

export interface ClientMetadata {
  /** User-facing app version (app.json `version`), e.g. "1.0.12". */
  appVersion: string | null;
  /** Native build number (Android versionCode / iOS build number). */
  buildNumber: string | null;
  /** "ios" | "android" | "web" | ... */
  platform: string;
  /** Build environment identity from the validated config module. */
  appEnv: string;
}

/**
 * Proposed header name for the app version, recorded here so the P0.3a
 * negotiation has exactly one place to land. NOT sent today.
 */
export const PROPOSED_APP_VERSION_HEADER = "X-App-Version";

export function getClientMetadata(appEnv: string): ClientMetadata {
  return {
    appVersion: Application.nativeApplicationVersion,
    buildNumber: Application.nativeBuildVersion,
    platform: Platform.OS,
    appEnv,
  };
}

/**
 * Header provider passed to the API client. Returns no headers until a
 * metadata header contract is agreed with the backend (see file header).
 */
export function metadataHeaders(): Record<string, string> {
  return {};
}
