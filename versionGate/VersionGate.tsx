/**
 * Version gate provider (P0.3a) — the app-entry gate required by hub
 * §14.4 and §14.1 ("the first release binary must include the version
 * gate").
 *
 * Placement: mounted in App.tsx between QueryProvider and the rest of
 * the tree (AuthProvider, NavigationContainer, DeepLinkProvider). The
 * evaluation runs before any app content renders:
 *
 * - While the first check runs, only a neutral loading view renders.
 * - Below `minimum_version`, the blocking update screen renders
 *   INSTEAD of the children, so the navigation tree — and with it all
 *   deep-link handling — is never mounted. A deep link cannot bypass
 *   the gate; the P0.5 intake (mounted above the gate) captures and
 *   holds the link, and the deep-link coordinator delivers it once
 *   the app is allowed in.
 * - Between minimum and latest, the app renders with a dismissible
 *   update banner over it.
 * - At or above latest (and on ANY failure anywhere in the check), the
 *   app renders normally. The gate fails open, always: a Remote
 *   Config outage, a missing native module, or a malformed policy can
 *   never lock a user out. The gate is a UI entry gate, not a
 *   security control; API authentication and authorization are
 *   unchanged and remain enforced by the server on every request.
 *
 * Recheck: the evaluation re-runs whenever the app returns to the
 * foreground (AppState "active") and on demand from the blocking
 * screen, re-reading the installed version each time — so a user who
 * updates in the store and comes back is let in without a cold
 * restart. Remote Config's minimum fetch interval throttles actual
 * network refetches; re-evaluation against already-activated values
 * is what makes the recovery path work.
 */
import React, {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, Linking } from "react-native";
import { GateTelemetryEmitter } from "../monitoring/gateTelemetry";
import { monitoring } from "../monitoring/index";
import { analytics } from "../analytics";
import {
  DEFAULT_POLICY,
  GateEvaluation,
  evaluateGate,
  resolveGateRender,
} from "./policy";
import { loadVersionPolicy } from "./fetchPolicy";
import {
  GateCheckingView,
  UpdateAvailableBanner,
  UpdateRequiredScreen,
} from "./UpdateScreens";

const OPEN_EVALUATION: GateEvaluation = {
  state: "current",
  policy: DEFAULT_POLICY,
  installedVersion: "",
};

/**
 * The gate's PUBLIC render state (added in P0.5). Consumers that must
 * coordinate with the gate — the deep-link pipeline is the first —
 * read this context instead of reaching into the gate's internals.
 * The value is exactly the `GateRender` the gate computed for itself:
 * "loading" | "blocked" | "app" | "app-with-prompt". Note the context
 * is provided on every branch, including "blocked", but the blocked
 * branch renders no children, so consumers observe the blocked state
 * by being unmounted (their cleanup runs) and observe recovery by
 * remounting under "app" / "app-with-prompt".
 */
const VersionGateContext =
  createContext<ReturnType<typeof resolveGateRender>>("loading");

export function useVersionGateRender(): ReturnType<typeof resolveGateRender> {
  return useContext(VersionGateContext);
}

export function VersionGate({ children }: { children: ReactNode }) {
  const [evaluation, setEvaluation] = useState<GateEvaluation | null>(null);
  const [dismissedForLatestVersion, setDismissedForLatestVersion] = useState<
    string | null
  >(null);
  const [rechecking, setRechecking] = useState(false);
  const checkingRef = useRef(false);
  // P0.6 telemetry: emits one privacy-safe event per distinct gate
  // outcome (see monitoring/gateTelemetry.ts). Observational only —
  // it reads the same values the gate already computed and never
  // influences the evaluation, the policy, or the render.
  const gateTelemetryRef = useRef<GateTelemetryEmitter | null>(null);
  if (gateTelemetryRef.current === null) {
    gateTelemetryRef.current = new GateTelemetryEmitter((name, context) => {
      monitoring.reportEvent(name, context);
    });
  }

  const runCheck = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setRechecking(true);
    try {
      // Loaded dynamically: if a build does not include the native
      // Remote Config module yet, the import or any call inside fails
      // and the gate opens instead of crashing app startup.
      const remote = await import("./remoteConfig").catch(() => null);
      if (remote === null) {
        gateTelemetryRef.current?.emit({
          platform: null,
          installedVersion: "",
          state: OPEN_EVALUATION.state,
          policy: DEFAULT_POLICY,
          origin: "unavailable",
        });
        setEvaluation(OPEN_EVALUATION);
        return;
      }
      const platform = remote.getGatePlatform();
      const installedVersion = remote.getInstalledAppVersion();
      if (platform === null || !installedVersion) {
        gateTelemetryRef.current?.emit({
          platform,
          installedVersion: installedVersion ?? "",
          state: OPEN_EVALUATION.state,
          policy: DEFAULT_POLICY,
          origin: "unavailable",
        });
        setEvaluation(OPEN_EVALUATION);
        return;
      }
      const loaded = await loadVersionPolicy({
        source: remote.createRemoteConfigSource(),
        platform,
      });
      const evaluation = evaluateGate(installedVersion, loaded.policy);
      gateTelemetryRef.current?.emit({
        platform,
        installedVersion,
        state: evaluation.state,
        policy: loaded.policy,
        origin: loaded.origin,
        reason: loaded.reason,
      });
      setEvaluation(evaluation);
    } catch {
      // Fail open: no configuration problem may block the app.
      gateTelemetryRef.current?.emit({
        platform: null,
        installedVersion: "",
        state: OPEN_EVALUATION.state,
        policy: DEFAULT_POLICY,
        origin: "unavailable",
      });
      setEvaluation(OPEN_EVALUATION);
    } finally {
      checkingRef.current = false;
      setRechecking(false);
    }
  }, []);

  // P0.11: the gate's blocking outcome is an analytics event too —
  // once per required policy (keyed by latest version), not once
  // per recheck. `version_gate_dismissed` is logged in the banner's
  // onDismiss below. Both are fire-and-forget and never influence
  // the evaluation or the render.
  const blockedLoggedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (evaluation?.state === "required") {
      const key = evaluation.policy.latestVersion;
      if (blockedLoggedForRef.current !== key) {
        blockedLoggedForRef.current = key;
        analytics.log("version_gate_blocked");
      }
    } else {
      blockedLoggedForRef.current = null;
    }
  }, [evaluation]);

  useEffect(() => {
    // Deferred a tick so the check's state updates land outside the
    // effect body itself; the first render is the checking view.
    const timer = setTimeout(() => {
      void runCheck();
    }, 0);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void runCheck();
      }
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [runCheck]);

  const render = resolveGateRender({
    evaluation,
    dismissedForLatestVersion,
  });

  if (render === "loading") {
    return (
      <VersionGateContext.Provider value={render}>
        <GateCheckingView />
      </VersionGateContext.Provider>
    );
  }

  if (render === "blocked" && evaluation !== null) {
    return (
      <VersionGateContext.Provider value={render}>
        <UpdateRequiredScreen
          policy={evaluation.policy}
          installedVersion={evaluation.installedVersion}
          rechecking={rechecking}
          onRecheck={() => {
            void runCheck();
          }}
          onUpdate={() => {
            void Linking.openURL(evaluation.policy.updateUrl);
          }}
        />
      </VersionGateContext.Provider>
    );
  }

  return (
    <VersionGateContext.Provider value={render}>
      {children}
      {render === "app-with-prompt" && evaluation !== null && (
        <UpdateAvailableBanner
          policy={evaluation.policy}
          onUpdate={() => {
            void Linking.openURL(evaluation.policy.updateUrl);
          }}
          onDismiss={() => {
            // P0.11: the user dismissed the optional-update nudge.
            analytics.log("version_gate_dismissed");
            setDismissedForLatestVersion(evaluation.policy.latestVersion);
          }}
        />
      )}
    </VersionGateContext.Provider>
  );
}
