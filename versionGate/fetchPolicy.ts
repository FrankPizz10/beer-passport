/**
 * Version-policy loading (P0.3a): fetch + validate orchestration over
 * an injected Remote Config source, so the whole flow is testable
 * headlessly with a fake source (see `scripts/test-gate.mjs`).
 *
 * This function NEVER throws and NEVER blocks the app on a config
 * problem. Fetch rejection, fetch timeout, offline, a missing native
 * module, and invalid remote values all resolve to the bundled default
 * policy with `origin: "defaults"` — the fail-open path defined in
 * `versionGate/policy.ts`.
 */
import {
  DEFAULT_POLICY,
  GatePlatform,
  VersionPolicy,
  policyParameterKeys,
  validatePolicy,
} from "./policy";

/**
 * The minimal surface the gate needs from a Remote Config backend.
 * `versionGate/remoteConfig.ts` adapts @react-native-firebase/
 * remote-config to this shape; tests provide fakes.
 */
export interface RemoteConfigSource {
  /** Fetch fresh values and activate them. May reject or hang. */
  fetchAndActivate: () => Promise<unknown>;
  /** Read one activated (or default) string value. */
  getString: (key: string) => string;
}

export interface LoadedPolicy {
  policy: VersionPolicy;
  /** "remote" when a validated remote policy is in force. */
  origin: "remote" | "defaults";
  /** Why the remote policy is not in force, when origin is "defaults". */
  reason?: string;
}

/** Hard bound on a single policy fetch; the app never waits longer. */
export const POLICY_FETCH_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Remote Config fetch timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Loads the version policy for one platform: fetch (bounded by
 * `timeoutMs`), read the platform's three parameters, validate them as
 * a unit. Any failure at any step returns the bundled defaults.
 */
export async function loadVersionPolicy(input: {
  source: RemoteConfigSource;
  platform: GatePlatform;
  timeoutMs?: number;
}): Promise<LoadedPolicy> {
  const { source, platform } = input;
  const timeoutMs = input.timeoutMs ?? POLICY_FETCH_TIMEOUT_MS;
  try {
    await withTimeout(source.fetchAndActivate(), timeoutMs);
  } catch (error) {
    return {
      policy: DEFAULT_POLICY,
      origin: "defaults",
      reason:
        error instanceof Error ? error.message : "Remote Config fetch failed",
    };
  }
  try {
    const keys = policyParameterKeys(platform);
    const validation = validatePolicy(platform, {
      minimumVersion: source.getString(keys.minimum),
      latestVersion: source.getString(keys.latest),
      updateUrl: source.getString(keys.updateUrl),
    });
    if (!validation.ok) {
      return {
        policy: DEFAULT_POLICY,
        origin: "defaults",
        reason: validation.reason,
      };
    }
    return { policy: validation.policy, origin: "remote" };
  } catch (error) {
    return {
      policy: DEFAULT_POLICY,
      origin: "defaults",
      reason:
        error instanceof Error
          ? error.message
          : "Remote Config values unreadable",
    };
  }
}
