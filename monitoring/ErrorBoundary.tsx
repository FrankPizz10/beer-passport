/**
 * App error boundary (P0.6).
 *
 * A React class boundary (React has no hook equivalent for
 * `getDerivedStateFromError` / `componentDidCatch`) with a deliberately
 * plain fallback: what happened in user terms, one recovery action,
 * and — when a retry has already failed once — guidance to restart
 * the app. The fallback NEVER shows the error message, a stack trace,
 * or any internal detail; the caught error goes to the monitoring
 * layer (`monitoring/index.ts`) with only the boundary name, the
 * failure count, and the top component name from the component stack
 * (component names are code, not user data).
 *
 * Placement (App.tsx) is two instances, on purpose:
 *
 * - An OUTER boundary wraps the version gate and everything under it.
 *   If the gate's own UI (or the connectivity banner) ever crashes,
 *   the user gets this safe fallback instead of a dead app, and the
 *   retry remounts the gate, which re-runs its check.
 * - An INNER boundary sits inside the gate, wrapping the auth and
 *   navigation tree. A rendering crash in a screen is contained there:
 *   the gate component above it is untouched, so if the gate is in
 *   its blocking state its screen is not even mounted with the app —
 *   and if the gate later transitions to blocked, it replaces the
 *   whole subtree (fallback included) with the update screen. An app
 *   crash can never take the gate's blocking screen down, and the
 *   gate never masks an app crash: while the app is allowed in, the
 *   crash surfaces here, not behind gate UI.
 *
 * Reporting happens in `componentDidCatch`, exactly once per caught
 * failure (the reporter's dedupe window is a backstop, not the
 * mechanism). The pure state machine behind the fallback lives in
 * `monitoring/boundaryState.ts`.
 */
import React from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { themes } from "../theme/theme";
import {
  BoundaryMachineState,
  boundaryMachineReducer,
  initialBoundaryMachineState,
} from "./boundaryState";
import { monitoring } from "./index";

interface AppErrorBoundaryProps {
  /** Short identifier attached to reports ("root", "app"). */
  boundaryName: string;
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  machine: BoundaryMachineState;
  /** The caught error, held only to key the fallback; never rendered. */
  caughtError: Error | null;
}

/** First component name from a React component stack, if present. */
function topComponentName(
  componentStack: string | null | undefined,
): string | undefined {
  if (!componentStack) return undefined;
  const firstLine = componentStack
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  return firstLine?.replace(/^in\s+/, "") || undefined;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    machine: initialBoundaryMachineState,
    caughtError: null,
  };

  static getDerivedStateFromError(
    error: Error,
  ): Partial<AppErrorBoundaryState> {
    return { caughtError: error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.setState((previous) => ({
      machine: boundaryMachineReducer(previous.machine, { type: "caught" }),
    }));
    monitoring.reportError(error, {
      boundary: this.props.boundaryName,
      component: topComponentName(info.componentStack),
    });
  }

  private handleRetry = (): void => {
    this.setState((previous) => ({
      machine: boundaryMachineReducer(previous.machine, { type: "retry" }),
      caughtError: null,
    }));
  };

  render(): React.ReactNode {
    const { machine, caughtError } = this.state;
    if (caughtError === null && !machine.crashed) {
      return this.props.children;
    }
    return (
      <BoundaryFallback
        persistent={machine.persistent}
        onRetry={this.handleRetry}
      />
    );
  }
}

/**
 * This fallback can render even if a provider fails. Resolve the same
 * semantic theme directly from the device appearance without context.
 */
function BoundaryFallback({
  persistent,
  onRetry,
}: {
  persistent: boolean;
  onRetry: () => void;
}) {
  const colors = themes[useColorScheme() === "dark" ? "dark" : "light"].colors;
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text
        style={[styles.title, { color: colors.title }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
      >
        Something went wrong
      </Text>
      <Text
        style={[styles.message, { color: colors.textPrimary }]}
        maxFontSizeMultiplier={1.2}
      >
        Beer Passport ran into a problem and could not show this screen. Your
        account and your logged beers are safe.
      </Text>
      {persistent && (
        <Text
          style={[styles.message, { color: colors.textPrimary }]}
          maxFontSizeMultiplier={1.2}
        >
          This keeps happening after a retry. Please close the app completely
          and open it again. If it still fails, an update from the app store may
          be needed.
        </Text>
      )}
      <TouchableOpacity
        style={[
          styles.retryButton,
          {
            backgroundColor: colors.highlight,
            borderColor: colors.actionBorder,
          },
        ]}
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Try again"
      >
        <Text
          style={[styles.retryButtonText, { color: colors.highlightText }]}
          maxFontSizeMultiplier={1.2}
        >
          Try again
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 12,
    textAlign: "center",
  },
  message: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 12,
  },
  retryButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 32,
    marginTop: 8,
  },
  retryButtonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
});
