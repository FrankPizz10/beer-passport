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
 *   the gate; the existing providers handle the link normally once
 *   the app is allowed in (the OS / React Navigation retain it).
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
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, Linking } from "react-native";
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

export function VersionGate({ children }: { children: ReactNode }) {
  const [evaluation, setEvaluation] = useState<GateEvaluation | null>(null);
  const [dismissedForLatestVersion, setDismissedForLatestVersion] =
    useState<string | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const checkingRef = useRef(false);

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
        setEvaluation(OPEN_EVALUATION);
        return;
      }
      const platform = remote.getGatePlatform();
      const installedVersion = remote.getInstalledAppVersion();
      if (platform === null || !installedVersion) {
        setEvaluation(OPEN_EVALUATION);
        return;
      }
      const loaded = await loadVersionPolicy({
        source: remote.createRemoteConfigSource(),
        platform,
      });
      setEvaluation(evaluateGate(installedVersion, loaded.policy));
    } catch {
      // Fail open: no configuration problem may block the app.
      setEvaluation(OPEN_EVALUATION);
    } finally {
      checkingRef.current = false;
      setRechecking(false);
    }
  }, []);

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
    return <GateCheckingView />;
  }

  if (render === "blocked" && evaluation !== null) {
    return (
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
    );
  }

  return (
    <>
      {children}
      {render === "app-with-prompt" && evaluation !== null && (
        <UpdateAvailableBanner
          policy={evaluation.policy}
          onUpdate={() => {
            void Linking.openURL(evaluation.policy.updateUrl);
          }}
          onDismiss={() => {
            setDismissedForLatestVersion(evaluation.policy.latestVersion);
          }}
        />
      )}
    </>
  );
}
