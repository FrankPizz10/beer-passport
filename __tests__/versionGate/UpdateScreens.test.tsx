/**
 * Render tests for the version-gate screens (P0.3a surfaces, P0.7
 * Jest layer). The policy logic itself is covered headlessly by
 * scripts/test-gate.mjs; these tests pin the rendered contract:
 * headings and body copy, accessibility labels, and button behavior.
 */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, userEvent } from "@testing-library/react-native";
import React from "react";
import { StyleSheet } from "react-native";
import { lightTheme } from "../../theme/theme";
import { ThemeProvider } from "../../theme/ThemeProvider";
import type { VersionPolicy } from "../../versionGate/policy";
import {
  GateCheckingView,
  UpdateAvailableBanner,
  UpdateRequiredScreen,
} from "../../versionGate/UpdateScreens";

// Explicit cleanup: with @jest/globals imports RNTL's automatic
// cleanup does not register, and rendered trees leak between tests.
afterEach(cleanup);

const POLICY: VersionPolicy = {
  minimumVersion: "2.0.0",
  latestVersion: "2.0.0",
  updateUrl: "https://apps.apple.com/app/beer-passport/id6476255138",
};

describe("UpdateRequiredScreen", () => {
  it("renders the blocking message with installed and minimum versions", async () => {
    const screen = await render(
      <UpdateRequiredScreen
        policy={POLICY}
        installedVersion="1.0.12"
        onRecheck={() => undefined}
        rechecking={false}
        onUpdate={() => undefined}
      />,
    );
    expect(
      screen.getByRole("header", { name: "Update required" }),
    ).toBeOnTheScreen();
    expect(screen.getByText(/no longer supported/)).toBeOnTheScreen();
    expect(screen.getByText(/1\.0\.12/)).toBeOnTheScreen();
    expect(screen.getByText(/2\.0\.0 or newer/)).toBeOnTheScreen();
  });

  it("wires the store and recheck buttons to their callbacks", async () => {
    const onUpdate = jest.fn();
    const onRecheck = jest.fn();
    const screen = await render(
      <UpdateRequiredScreen
        policy={POLICY}
        installedVersion="1.0.12"
        onRecheck={onRecheck}
        rechecking={false}
        onUpdate={onUpdate}
      />,
    );
    const user = userEvent.setup();
    await user.press(
      screen.getByLabelText("Update Beer Passport in the app store"),
    );
    expect(onUpdate).toHaveBeenCalledTimes(1);
    await user.press(
      screen.getByLabelText("Check again to see if the app has been updated"),
    );
    expect(onRecheck).toHaveBeenCalledTimes(1);
  });

  it("omits the store button when no update URL is configured", async () => {
    const screen = await render(
      <UpdateRequiredScreen
        policy={{ ...POLICY, updateUrl: "" }}
        installedVersion="1.0.12"
        onRecheck={() => undefined}
        rechecking={false}
        onUpdate={() => undefined}
      />,
    );
    expect(
      screen.queryByLabelText("Update Beer Passport in the app store"),
    ).toBeNull();
    expect(
      screen.getByLabelText("Check again to see if the app has been updated"),
    ).toBeOnTheScreen();
  });
});

describe("UpdateAvailableBanner", () => {
  it("renders the nudge and dismiss/update actions", async () => {
    const onUpdate = jest.fn();
    const onDismiss = jest.fn();
    const screen = await render(
      <UpdateAvailableBanner
        policy={POLICY}
        onUpdate={onUpdate}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/is available/)).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Dismiss the update reminder"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    await user.press(
      screen.getByLabelText("Update Beer Passport in the app store"),
    );
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("UpdateScreens appearance plumbing (P0.10)", () => {
  it("renders the blocking screen under the dark provider unchanged in structure", async () => {
    const screen = await render(
      <ThemeProvider appearance="dark">
        <UpdateRequiredScreen
          policy={POLICY}
          installedVersion="1.0.12"
          onRecheck={() => undefined}
          rechecking={false}
          onUpdate={() => undefined}
        />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("header", { name: "Update required" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Update Beer Passport in the app store"),
    ).toBeOnTheScreen();
  });

  it("resolves the primary action from the light theme by default", async () => {
    const screen = await render(
      <UpdateRequiredScreen
        policy={POLICY}
        installedVersion="1.0.12"
        onRecheck={() => undefined}
        rechecking={false}
        onUpdate={() => undefined}
      />,
    );
    const button = screen.getByLabelText(
      "Update Beer Passport in the app store",
    );
    const style = StyleSheet.flatten(button.props.style) as Record<
      string,
      unknown
    >;
    // The gate's primary action consumes the active semantic role.
    expect(style.backgroundColor).toBe(lightTheme.colors.primary);
    expect(style.minHeight).toBe(48);
  });
});

describe("GateCheckingView", () => {
  it("renders the neutral checking state with its accessibility label", async () => {
    const screen = await render(<GateCheckingView />);
    expect(
      screen.getByLabelText("Checking for required updates"),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "BEER PASSPORT" }),
    ).toBeOnTheScreen();
  });
});
