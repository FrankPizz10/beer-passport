/**
 * Version-gate policy core (P0.3a) — pure logic, no React Native, no
 * Firebase. Everything in this module is unit-testable headlessly (see
 * `scripts/test-gate.mjs`).
 *
 * The gate implements hub `operations/BeerPassport_P0_Implementation.md`
 * §14.4: a per-platform Remote Config policy of `minimum_version`,
 * `latest_version`, and `update_url` decides, against the INSTALLED
 * binary version (read via expo-application, never the OTA manifest),
 * whether the app opens normally, shows a dismissible update nudge, or
 * blocks on a required-update screen.
 *
 * Fail-open is total: bundled defaults evaluate every real install as
 * current, and any remote policy that fails validation is discarded in
 * favor of those defaults. The gate is a UI entry gate only — it never
 * weakens or replaces API authentication or authorization, which stay
 * enforced server-side on every request.
 */
import { z } from "zod";

export type GatePlatform = "ios" | "android";

export type GateState =
  /** Installed version is at or above `latest_version`: normal entry. */
  | "current"
  /** Between minimum and latest: normal entry plus a dismissible nudge. */
  | "optional"
  /** Below `minimum_version`: blocking required-update screen. */
  | "required";

export interface VersionPolicy {
  minimumVersion: string;
  latestVersion: string;
  /** Store listing URL for this platform; "" when none is configured. */
  updateUrl: string;
}

/**
 * Remote Config parameter names. Values are per-platform by suffix so
 * iOS and Android policies are set and rolled out independently in the
 * Firebase console (see docs/version-gate.md for the console checklist).
 */
export function policyParameterKeys(platform: GatePlatform): {
  minimum: string;
  latest: string;
  updateUrl: string;
} {
  return {
    minimum: `minimum_version_${platform}`,
    latest: `latest_version_${platform}`,
    updateUrl: `update_url_${platform}`,
  };
}

/**
 * Bundled defaults, also registered as Remote Config in-app defaults.
 * They must keep the gate permanently open: minimum and latest are the
 * lowest possible version, so every installed build evaluates as
 * "current", and there is no update URL to send anyone to. A build that
 * never reaches Remote Config behaves exactly as V1 did.
 */
export const DEFAULT_POLICY: VersionPolicy = {
  minimumVersion: "0.0.0",
  latestVersion: "0.0.0",
  updateUrl: "",
};

/** All six Remote Config parameters at their bundled default values. */
export const REMOTE_CONFIG_DEFAULTS: Record<string, string> = {
  minimum_version_ios: DEFAULT_POLICY.minimumVersion,
  latest_version_ios: DEFAULT_POLICY.latestVersion,
  update_url_ios: DEFAULT_POLICY.updateUrl,
  minimum_version_android: DEFAULT_POLICY.minimumVersion,
  latest_version_android: DEFAULT_POLICY.latestVersion,
  update_url_android: DEFAULT_POLICY.updateUrl,
};

// ---------- semantic version handling ----------

/**
 * Parses a version string into numeric segments, or returns null when
 * the string is not a plain dotted-numeric version. A leading "v" and a
 * "+build" suffix are tolerated (build metadata never affects ordering);
 * prerelease tags and anything else non-numeric are rejected, so a
 * malformed policy value fails validation instead of comparing oddly.
 */
export function parseVersion(version: string): number[] | null {
  if (typeof version !== "string") return null;
  const core = version.trim().replace(/^v/, "").split("+")[0];
  if (!/^\d+(\.\d+)*$/.test(core)) return null;
  const segments = core.split(".").map((part) => Number(part));
  if (segments.some((n) => !Number.isSafeInteger(n) || n < 0)) return null;
  return segments;
}

export function isValidVersion(version: string): boolean {
  return parseVersion(version) !== null;
}

/**
 * Numeric segment-by-segment comparison: returns a negative number when
 * `a < b`, 0 when equal, positive when `a > b`. Missing trailing
 * segments count as 0, so "2.1" equals "2.1.0". Comparison is numeric,
 * never lexicographic: 2.10.0 > 2.9.0. Returns null when either input
 * is unparseable; callers must treat null as "cannot decide" and fail
 * open.
 */
export function compareVersions(a: string, b: string): number | null {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (pa === null || pb === null) return null;
  const length = Math.max(pa.length, pb.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// ---------- remote policy validation ----------

/** Store hosts a remote `update_url` may point at, per platform. */
const STORE_HOSTS: Record<GatePlatform, readonly string[]> = {
  ios: ["apps.apple.com", "itunes.apple.com"],
  android: ["play.google.com"],
};

const versionString = z.string().refine(isValidVersion, {
  error: "must be a dotted-numeric version such as 2.1.0",
});

const rawPolicySchema = z.object({
  minimumVersion: versionString,
  latestVersion: versionString,
  updateUrl: z.string(),
});

export type PolicyValidation =
  { ok: true; policy: VersionPolicy } | { ok: false; reason: string };

function isAllowlistedStoreUrl(platform: GatePlatform, raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" && STORE_HOSTS[platform].includes(url.hostname)
  );
}

/**
 * Validates raw string values read from Remote Config for one platform.
 * Rules (any failure discards the WHOLE remote policy for that
 * platform; there is no partial trust):
 * - both versions must be dotted-numeric versions;
 * - minimum_version must not exceed latest_version;
 * - update_url, when a remote policy would actually send the user
 *   somewhere (minimum or latest above the bundled floor), must be an
 *   https URL on the platform's allowlisted store hosts. An empty
 *   update_url is accepted only while the policy cannot block or nudge
 *   anyone (both versions at the floor), matching the bundled defaults.
 */
export function validatePolicy(
  platform: GatePlatform,
  raw: { minimumVersion: string; latestVersion: string; updateUrl: string },
): PolicyValidation {
  const parsed = rawPolicySchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      reason: parsed.error.issues[0]?.message ?? "malformed policy",
    };
  }
  const policy = parsed.data;
  const ordering = compareVersions(policy.minimumVersion, policy.latestVersion);
  if (ordering === null || ordering > 0) {
    return {
      ok: false,
      reason: "minimum_version is greater than latest_version",
    };
  }
  const floor = DEFAULT_POLICY.minimumVersion;
  const canDirectUsers =
    compareVersions(policy.minimumVersion, floor) !== 0 ||
    compareVersions(policy.latestVersion, floor) !== 0;
  if (policy.updateUrl === "") {
    if (canDirectUsers) {
      return {
        ok: false,
        reason: "update_url is missing for an active policy",
      };
    }
  } else if (!isAllowlistedStoreUrl(platform, policy.updateUrl)) {
    return { ok: false, reason: "update_url is not an allowlisted store URL" };
  }
  return { ok: true, policy };
}

// ---------- gate evaluation ----------

export interface GateEvaluation {
  state: GateState;
  policy: VersionPolicy;
  installedVersion: string;
}

/**
 * Decides the gate state for an installed version against a (validated)
 * policy. An unparseable installed version fails open as "current": the
 * gate must never block a user because the app could not read its own
 * version string.
 */
export function evaluateGate(
  installedVersion: string,
  policy: VersionPolicy,
): GateEvaluation {
  const vsMinimum = compareVersions(installedVersion, policy.minimumVersion);
  if (vsMinimum === null) return { state: "current", policy, installedVersion };
  if (vsMinimum < 0) return { state: "required", policy, installedVersion };
  const vsLatest = compareVersions(installedVersion, policy.latestVersion);
  if (vsLatest !== null && vsLatest < 0) {
    return { state: "optional", policy, installedVersion };
  }
  return { state: "current", policy, installedVersion };
}

/**
 * The optional-update nudge is dismissed per `latest_version` value:
 * dismissing hides it for that release only, and a later policy bump of
 * latest_version shows it again. Dismissal never applies to the
 * required state.
 */
export function shouldShowOptionalPrompt(
  evaluation: GateEvaluation,
  dismissedForLatestVersion: string | null,
): boolean {
  return (
    evaluation.state === "optional" &&
    dismissedForLatestVersion !== evaluation.policy.latestVersion
  );
}

export type GateRender =
  /** Initial evaluation has not finished; show the neutral loading view. */
  | "loading"
  /** Render the app normally. */
  | "app"
  /** Render the app with the dismissible update nudge over it. */
  | "app-with-prompt"
  /** Render the blocking required-update screen INSTEAD of the app. */
  | "blocked";

/**
 * Maps an evaluation to what the root component renders. A pending deep
 * link (`hasPendingDeepLink`) is accepted so tests can pin the §14.4
 * invariant: it NEVER changes the outcome. In particular a deep link
 * cannot turn "blocked" into app content; the navigation tree is simply
 * not mounted while blocked, and the link is handled by the existing
 * providers when the app is eventually allowed in.
 */
export function resolveGateRender(input: {
  evaluation: GateEvaluation | null;
  dismissedForLatestVersion: string | null;
  hasPendingDeepLink?: boolean;
}): GateRender {
  const { evaluation, dismissedForLatestVersion } = input;
  if (evaluation === null) return "loading";
  if (evaluation.state === "required") return "blocked";
  if (shouldShowOptionalPrompt(evaluation, dismissedForLatestVersion)) {
    return "app-with-prompt";
  }
  return "app";
}
