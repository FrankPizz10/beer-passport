import React from "react";
import { StyleSheet } from "react-native";
import { cleanup, render } from "@testing-library/react-native";
import { afterEach, describe, expect, it } from "@jest/globals";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { themes } from "../../theme/theme";
import { AuthField, AuthPage, authStyles } from "../../features/auth/AuthForm";

afterEach(cleanup);

describe("Heritage auth form", () => {
  it.each(["light", "dark"] as const)(
    "renders labeled fields in %s appearance",
    async (appearance) => {
      const screen = await render(
        <ThemeProvider appearance={appearance}>
          <AuthPage title="Welcome back">
            <AuthField
              label="Email address"
              value=""
              onChangeText={() => undefined}
              keyboardType="email-address"
            />
            <AuthField
              label="Password"
              value=""
              onChangeText={() => undefined}
              secureTextEntry
            />
          </AuthPage>
        </ThemeProvider>,
      );

      expect(screen.getByLabelText("Email address")).toBeOnTheScreen();
      expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(
        true,
      );
      expect(screen.getByLabelText("Show password")).toBeOnTheScreen();
      expect(screen.getByText("Welcome back")).toBeOnTheScreen();
      const scrollView = screen.getByTestId("auth-page-scroll-view");
      expect(
        screen.getByTestId("auth-page-scroll-view-safe-area").props.edges,
      ).toEqual({
        top: "additive",
        right: "additive",
        bottom: "additive",
        left: "additive",
      });
      expect(
        StyleSheet.flatten(
          screen.getByTestId("auth-page-scroll-view-keyboard-avoiding-view")
            .props.style,
        ).flex,
      ).toBe(1);
      expect(scrollView.props.keyboardShouldPersistTaps).toBe("handled");
      expect(scrollView.props.keyboardDismissMode).toBe("none");
      expect(
        StyleSheet.flatten(scrollView.props.contentContainerStyle),
      ).toMatchObject({
        flexGrow: 1,
        alignItems: "stretch",
      });
      expect(
        StyleSheet.flatten(screen.getByText("Beer Passport").props.style).color,
      ).toBe(themes[appearance].colors.title);
      expect(
        screen.getByText("Beer Passport").props.maxFontSizeMultiplier,
      ).toBe(1.3);
      expect(
        screen.getByText("Welcome back").props.maxFontSizeMultiplier,
      ).toBeUndefined();
    },
  );

  it("keeps the password visibility control at the shared touch target", async () => {
    const screen = await render(
      <ThemeProvider appearance="light">
        <AuthPage title="Welcome back">
          <AuthField
            label="Password"
            value=""
            onChangeText={() => undefined}
            secureTextEntry
          />
        </AuthPage>
      </ThemeProvider>,
    );
    const toggle = screen.getByLabelText("Show password");
    expect(StyleSheet.flatten(toggle.props.style)).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
  });

  it("keeps auth content fluid on compact widths and capped on large widths", () => {
    expect(authStyles.body).toMatchObject({
      width: "100%",
      maxWidth: 440,
      alignSelf: "center",
    });
  });
});
