/**
 * Theme selection tests (P0.10): the provider is the single place
 * the active appearance is resolved. The app defaults to light;
 * resolving dark must flow the dark theme object to consumers —
 * including shared primitives — with no consumer-side branching.
 * (Dark values are structural placeholders today; these tests
 * assert the PLUMBING, not a palette.)
 */
import { afterEach, describe, expect, it } from "@jest/globals";
import { cleanup, render } from "@testing-library/react-native";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../../components/Button";
import {
  ThemeProvider,
  useAppearanceMode,
  useTheme,
} from "../../theme/ThemeProvider";
import { darkTheme, lightTheme, type Theme } from "../../theme/theme";

afterEach(cleanup);

function ThemeProbe({
  onTheme,
}: {
  onTheme: (theme: Theme, mode: string) => void;
}) {
  const theme = useTheme();
  const mode = useAppearanceMode();
  onTheme(theme, mode);
  return <Text>probe</Text>;
}

describe("ThemeProvider selection", () => {
  it("defaults to the light theme without a provider (context default)", async () => {
    let seen: Theme | undefined;
    let seenMode: string | undefined;
    await render(
      <ThemeProbe
        onTheme={(theme, mode) => {
          seen = theme;
          seenMode = mode;
        }}
      />,
    );
    expect(seen).toBe(lightTheme);
    expect(seenMode).toBe("light");
  });

  it("defaults to light when no appearance is passed", async () => {
    let seen: Theme | undefined;
    await render(
      <ThemeProvider>
        <ThemeProbe
          onTheme={(theme) => {
            seen = theme;
          }}
        />
      </ThemeProvider>,
    );
    expect(seen).toBe(lightTheme);
  });

  it("resolves the dark theme object when appearance is dark", async () => {
    let seen: Theme | undefined;
    let seenMode: string | undefined;
    await render(
      <ThemeProvider appearance="dark">
        <ThemeProbe
          onTheme={(theme, mode) => {
            seen = theme;
            seenMode = mode;
          }}
        />
      </ThemeProvider>,
    );
    expect(seen).toBe(darkTheme);
    expect(seenMode).toBe("dark");
  });

  it("mode plumbing reaches a shared primitive unchanged", async () => {
    const screen = await render(
      <ThemeProvider appearance="dark">
        <Button
          variant="primary"
          label="Update now"
          onPress={() => undefined}
          accessibilityLabel="Update now"
        />
      </ThemeProvider>,
    );
    const button = screen.getByLabelText("Update now");
    const style = StyleSheet.flatten(button.props.style);
    // The primitive consumed the DARK theme's mapped role: when
    // real dark values land, this assertion follows the mapping.
    expect(style.backgroundColor).toBe(darkTheme.colors.primary);
    expect(style.minHeight).toBe(darkTheme.sizing.minTouchTarget);
  });
});
