/**
 * Theme selection tests (P0.10): the provider is the single place
 * the active appearance is resolved. Without an explicit
 * `appearance` prop it follows the device appearance
 * (useColorScheme), falling back to light when the system reports
 * none; the explicit prop always wins. Resolving dark must flow
 * the dark theme object to consumers — including shared
 * primitives — with no consumer-side branching. (Dark values are
 * structural placeholders today, identical to the light values;
 * these tests assert the PLUMBING and the placeholder parity, not
 * a palette.)
 */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render } from "@testing-library/react-native";
import React from "react";
import * as ReactNative from "react-native";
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

describe("ThemeProvider system appearance resolution", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function mockSystemScheme(scheme: "light" | "dark" | null) {
    return jest.spyOn(ReactNative, "useColorScheme").mockReturnValue(scheme);
  }

  async function renderProvider(appearance?: "light" | "dark") {
    let seen: Theme | undefined;
    let seenMode: string | undefined;
    await render(
      <ThemeProvider appearance={appearance}>
        <ThemeProbe
          onTheme={(theme, mode) => {
            seen = theme;
            seenMode = mode;
          }}
        />
      </ThemeProvider>,
    );
    return { theme: seen, mode: seenMode };
  }

  it("resolves the light theme when the system appearance is light", async () => {
    mockSystemScheme("light");
    const { theme, mode } = await renderProvider();
    expect(mode).toBe("light");
    expect(theme).toBe(lightTheme);
    expect(theme?.colors.background).toBe(lightTheme.colors.background);
  });

  it("resolves the dark theme when the system appearance is dark", async () => {
    mockSystemScheme("dark");
    const { theme, mode } = await renderProvider();
    expect(mode).toBe("dark");
    expect(theme).toBe(darkTheme);
  });

  it("falls back to light when the system reports no appearance", async () => {
    mockSystemScheme(null);
    const { theme, mode } = await renderProvider();
    expect(mode).toBe("light");
    expect(theme).toBe(lightTheme);
  });

  it("explicit appearance overrides a dark system appearance", async () => {
    mockSystemScheme("dark");
    const { theme, mode } = await renderProvider("light");
    expect(mode).toBe("light");
    expect(theme).toBe(lightTheme);
  });

  it("explicit appearance overrides a light system appearance", async () => {
    mockSystemScheme("light");
    const { theme, mode } = await renderProvider("dark");
    expect(mode).toBe("dark");
    expect(theme).toBe(darkTheme);
  });

  it("renders identical colors under system light and system dark (placeholder parity)", async () => {
    mockSystemScheme("light");
    const light = await renderProvider();
    mockSystemScheme("dark");
    const dark = await renderProvider();
    expect(light.mode).toBe("light");
    expect(dark.mode).toBe("dark");
    // The dark values are placeholders copied from light, so a
    // device in dark mode renders exactly today's colors. When a
    // real dark palette is approved, this assertion is revisited
    // with that design change.
    for (const role of Object.keys(
      lightTheme.colors,
    ) as (keyof typeof lightTheme.colors)[]) {
      expect(dark.theme?.colors[role]).toBe(light.theme?.colors[role]);
    }
  });
});
