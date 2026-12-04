/**
 * Version-gate telemetry (P0.6, consuming the P0.3a gate's existing
 * policy state — the gate itself is unchanged in behavior).
 *
 * One event, `version_gate_outcome`, per DISTINCT gate outcome per
 * app session. The gate re-evaluates on every foreground, so the
 * emitter dedupes by outcome signature: a user sitting at "current"
 * for a month produces one event, and a transition (policy raised,
 * fetch started failing, user updated) produces the next.
 *
 * Fields are limited to the privacy-safe set agreed in
 * docs/version-gate.md and hub §14.4: outcome, platform, installed
 * version, policy minimum/latest, policy origin, and a failure CLASS
 * for the fail-open paths. Version strings are not PII. The update
 * URL is never attached (URLs are excluded by the scrubbing rules
 * anyway), and no user identity of any kind is involved — adoption
 * is a population question.
 */
import type {
  GatePlatform,
  GateState,
  VersionPolicy,
} from "../versionGate/policy";
import type { ReportContext } from "./types";

export const GATE_OUTCOME_EVENT_NAME = "version_gate_outcome";

export type GateFailureClass =
  | "fetch-failed"
  | "fetch-timeout"
  | "policy-invalid"
  | "source-unavailable";

export interface GateOutcomeInput {
  /** Platform the policy was loaded for; null when it could not be read. */
  platform: GatePlatform | null;
  /** Installed binary version the gate evaluated; "" when unreadable. */
  installedVersion: string;
  /** The gate's evaluated state (fail-open paths evaluate "current"). */
  state: GateState;
  /** The policy in force (bundled defaults on every fail-open path). */
  policy: VersionPolicy;
  /**
   * Where the policy came from: a validated remote policy, the
   * bundled defaults after a fetch/validation failure, or
   * "unavailable" when the Remote Config source itself could not be
   * loaded (e.g. a binary without the native module).
   */
  origin: "remote" | "defaults" | "unavailable";
  /** The loader's failure reason (defaults paths only). */
  reason?: string;
}

/**
 * Buckets the policy loader's own reason strings into failure
 * classes. The strings are produced by `versionGate/fetchPolicy.ts`
 * and `versionGate/policy.ts` (fetch errors, the timeout message, and
 * validation reasons) — all app-generated, never server or user data.
 */
export function classifyGateFailure(reason?: string): GateFailureClass {
  if (!reason) return "fetch-failed";
  if (/timed out/i.test(reason)) return "fetch-timeout";
  if (
    /minimum_version|update_url|dotted-numeric|malformed|not an allowlisted/i.test(
      reason,
    )
  ) {
    return "policy-invalid";
  }
  return "fetch-failed";
}

/** Builds the event context for one gate outcome. Allowlisted fields only. */
export function buildGateOutcomeContext(
  input: GateOutcomeInput,
): ReportContext {
  const context: ReportContext = {
    outcome: input.origin === "remote" ? input.state : "fail-open",
    policyOrigin: input.origin === "unavailable" ? "defaults" : input.origin,
    policyMinimum: input.policy.minimumVersion,
    policyLatest: input.policy.latestVersion,
  };
  if (input.platform) context.gatePlatform = input.platform;
  if (input.installedVersion) {
    context.installedVersion = input.installedVersion;
  }
  if (input.origin === "unavailable") {
    context.failureClass = "source-unavailable";
  } else if (input.origin === "defaults") {
    context.failureClass = classifyGateFailure(input.reason);
  }
  return context;
}

/**
 * Emits gate outcomes through an injected report function, at most
 * once per distinct outcome signature. Returns whether an event was
 * emitted (for tests).
 */
export class GateTelemetryEmitter {
  private lastSignature: string | null = null;

  constructor(
    private readonly report: (name: string, context: ReportContext) => void,
  ) {}

  emit(input: GateOutcomeInput): boolean {
    const context = buildGateOutcomeContext(input);
    const signature = JSON.stringify(context);
    if (signature === this.lastSignature) return false;
    this.lastSignature = signature;
    this.report(GATE_OUTCOME_EVENT_NAME, context);
    return true;
  }
}
