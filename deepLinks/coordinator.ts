/**
 * Deep-link coordinator (P0.5): the stateful heart of the single
 * typed link pipeline. Pure and dependency-injected (clock + sinks),
 * so every delivery semantic is pinned by scripts/test-links.mjs.
 *
 * Responsibilities:
 *
 * - Intake: every inbound URL (cold-start initial URL and warm event
 *   listener alike) enters through `handleUrl`. Both paths are
 *   treated identically; the `source` is recorded only for logging.
 * - Validation: URLs are parsed by parse.ts. Nothing reaches the
 *   navigation sink unless it produced a fully validated destination.
 * - Dedupe: deliveries are keyed by the CANONICAL destination (so a
 *   canonical link and a legacy alias for the same target dedupe
 *   against each other) and stamped with the injected clock. A repeat
 *   delivery of the same destination inside the dedupe window is
 *   dropped. This is what makes the classic double delivery — the OS
 *   hands the cold-start URL to both `getInitialURL` and the event
 *   listener — navigate exactly once. After the window, a repeat
 *   delivery is a genuine new tap and navigates again.
 * - Holding and resume: a validated destination that arrives while
 *   access is incomplete (version gate checking/blocked, session
 *   initializing/signed-out, or navigation not mounted yet) is held
 *   in a single pending slot; the latest valid link wins. When access
 *   becomes complete, the pending destination is delivered exactly
 *   once and the slot clears — a later sign-in, gate recheck, or
 *   provider remount can never re-deliver it.
 * - Rejection: a malformed/unsupported/unsafe URL never navigates.
 *   The rejection is recorded and reported to the sink with whether
 *   the app may also reset to the default route (only when access is
 *   fully allowed; a signed-out user just gets the notice on the
 *   login screen). If no sink is attached yet (e.g. the gate is
 *   blocking and the provider is unmounted), the rejection stays
 *   recorded and is delivered when a sink attaches.
 *
 * Access model: the coordinator never reaches into the gate or auth
 * internals. The provider reports the gate's PUBLIC render state
 * (versionGate's context) mapped to `GateAccess`, and the P0.4
 * session status mapped to `SessionAccess`. Navigation is allowed
 * only when gate = allowed AND session = signedIn AND a sink is
 * attached and marked ready.
 */
import { parseDeepLink, type DeepLinkRejection } from "./parse";
import type { DeepLinkDestination } from "./routes";

export type DeepLinkSource = "initial" | "event";

/** The version gate's public state, as reported by the provider. */
export type GateAccess = "checking" | "blocked" | "allowed";

/** The P0.4 session state, reduced to what link delivery needs. */
export type SessionAccess = "initializing" | "signedOut" | "signedIn";

export interface DeepLinkRejectionOutcome {
  rejection: DeepLinkRejection;
  /**
   * True when the app was fully usable at delivery time, so the
   * provider may also land the user on the default route instead of
   * leaving them wherever a bad link found them.
   */
  navigateToDefault: boolean;
}

export interface DeepLinkSinks {
  navigate: (destination: DeepLinkDestination) => void;
  onRejected: (outcome: DeepLinkRejectionOutcome) => void;
}

export interface DeepLinkCoordinatorOptions {
  /** Repeat deliveries inside this window are duplicates. */
  dedupeWindowMs?: number;
  now?: () => number;
}

export const DEFAULT_DEDUPE_WINDOW_MS = 10_000;

export class DeepLinkCoordinator {
  private sinks: DeepLinkSinks | null = null;
  private gateAccess: GateAccess = "checking";
  private sessionAccess: SessionAccess = "initializing";
  private navigationReady = false;
  private pending: DeepLinkDestination | null = null;
  private lastRejection: DeepLinkRejection | null = null;
  private rejectionDelivered = false;
  private readonly deliveries = new Map<string, number>();
  private readonly dedupeWindowMs: number;
  private readonly now: () => number;

  constructor(options: DeepLinkCoordinatorOptions = {}) {
    this.dedupeWindowMs =
      options.dedupeWindowMs ?? DEFAULT_DEDUPE_WINDOW_MS;
    this.now = options.now ?? (() => Date.now());
  }

  // ----- sink lifecycle (owned by DeepLinkProvider) -----

  attachSinks(sinks: DeepLinkSinks): void {
    this.sinks = sinks;
    this.flush();
    this.deliverRejection();
  }

  detachSinks(): void {
    this.sinks = null;
    this.navigationReady = false;
  }

  setNavigationReady(ready: boolean): void {
    this.navigationReady = ready;
    if (ready) {
      this.flush();
      this.deliverRejection();
    }
  }

  // ----- access reporting (owned by DeepLinkProvider) -----

  setGateAccess(access: GateAccess): void {
    if (this.gateAccess === access) return;
    this.gateAccess = access;
    this.flush();
  }

  setSessionAccess(access: SessionAccess): void {
    if (this.sessionAccess === access) return;
    this.sessionAccess = access;
    this.flush();
  }

  // ----- intake -----

  handleUrl(url: string | null, source: DeepLinkSource): void {
    void source; // Delivery is identical for cold and warm links.
    if (url === null) return;
    const result = parseDeepLink(url);
    if (!result.ok) {
      this.lastRejection = result.rejection;
      this.rejectionDelivered = false;
      this.deliverRejection();
      return;
    }
    const destination = result.destination;
    const now = this.now();
    const lastDelivery = this.deliveries.get(destination.key);
    if (
      lastDelivery !== undefined &&
      now - lastDelivery < this.dedupeWindowMs
    ) {
      return; // Duplicate delivery of the same destination.
    }
    this.deliveries.set(destination.key, now);
    this.pruneDeliveries(now);
    if (this.canNavigate()) {
      this.deliver(destination);
    } else {
      // Held for sign-in / gate / navigation readiness. The latest
      // valid link wins; it is consumed by exactly one resume.
      this.pending = destination;
    }
  }

  // ----- observable state (provider banner + tests) -----

  getPendingDestination(): DeepLinkDestination | null {
    return this.pending;
  }

  getLastRejection(): DeepLinkRejection | null {
    return this.lastRejection;
  }

  /** The user dismissed the invalid-link notice. */
  clearRejection(): void {
    this.lastRejection = null;
    this.rejectionDelivered = false;
  }

  // ----- internals -----

  private canNavigate(): boolean {
    return (
      this.gateAccess === "allowed" &&
      this.sessionAccess === "signedIn" &&
      this.navigationReady &&
      this.sinks !== null
    );
  }

  private deliver(destination: DeepLinkDestination): void {
    if (this.sinks === null) return;
    // Re-stamp at delivery time so a duplicate event arriving right
    // after a (possibly much later) resume is still inside a window.
    this.deliveries.set(destination.key, this.now());
    this.sinks.navigate(destination);
  }

  private flush(): void {
    if (this.pending === null || !this.canNavigate()) return;
    const destination = this.pending;
    this.pending = null;
    this.deliver(destination);
  }

  private deliverRejection(): void {
    if (
      this.lastRejection === null ||
      this.rejectionDelivered ||
      this.sinks === null ||
      !this.navigationReady
    ) {
      return;
    }
    this.rejectionDelivered = true;
    this.sinks.onRejected({
      rejection: this.lastRejection,
      navigateToDefault: this.canNavigate(),
    });
  }

  private pruneDeliveries(now: number): void {
    if (this.deliveries.size < 64) return;
    for (const [key, ts] of this.deliveries) {
      if (now - ts >= this.dedupeWindowMs) this.deliveries.delete(key);
    }
  }
}

/**
 * The app-wide instance. Intake (mounted above the version gate, so
 * it is alive while the gate blocks) feeds it; DeepLinkProvider
 * (mounted inside the gate/auth/navigation tree) attaches the sinks
 * and reports access. Module-level state is what lets a link survive
 * the gate's unmount/remount cycle and the auth provider's absence.
 */
export const deepLinkCoordinator = new DeepLinkCoordinator();
