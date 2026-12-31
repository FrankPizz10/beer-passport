/**
 * Development-only crash-test trigger UI (P0.6 acceptance).
 *
 * Renders a small button only when the crash test is armed
 * (`EXPO_PUBLIC_CRASH_TEST=true` in a development build; the config
 * layer refuses the flag in preview/production). Tapping it arms a
 * render of the controlled crash, which the surrounding
 * `AppErrorBoundary` catches — the exact path a real rendering failure
 * takes. Renders nothing at all when not armed.
 */
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { config } from "../Constants/env";
import { throwControlledTestCrash } from "./testCrash";
import { useTheme } from "../theme/ThemeProvider";

export function CrashTestTrigger(): React.ReactNode {
  const { colors } = useTheme();
  const [armed, setArmed] = useState(false);

  if (!config.crashTestEnabled) {
    return null;
  }
  if (armed) {
    // Deliberate render failure; the app error boundary catches this.
    throwControlledTestCrash();
  }
  return (
    <TouchableOpacity
      style={[styles.button, { backgroundColor: colors.danger }]}
      onPress={() => setArmed(true)}
      accessibilityRole="button"
      accessibilityLabel="Trigger a controlled test crash"
    >
      <Text
        style={[styles.label, { color: colors.dangerText }]}
        maxFontSizeMultiplier={1.2}
      >
        Trigger test crash (P0.6 dev only)
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  label: {
    fontSize: 13,
    fontWeight: "bold",
  },
});
