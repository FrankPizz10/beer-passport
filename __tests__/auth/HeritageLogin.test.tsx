import React from "react";
import { StyleSheet } from "react-native";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { themes } from "../../theme/theme";
import { mockAuthContextModule } from "../helpers/mockAuthContext";
import LoginScreen from "../../features/auth/LoginScreen";
import type { LoginProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
jest.mock("../../auth/AuthContext", () => mockAuthContextModule);
jest.mock("../../auth/firebase", () => ({ auth: {} }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate, replace: jest.fn() }),
}));
jest.mock("../../auth/providersClient", () => ({
  isGoogleSignInConfigured: () => true,
  isAppleSignInAvailable: async () => true,
  providerSignInFlow: {},
}));

afterEach(cleanup);
describe("Heritage Login", () => {
  it.each(["light", "dark"] as const)(
    "renders %s without authenticated tabs",
    async (appearance) => {
      const screen = await render(
        <ThemeProvider appearance={appearance}>
          <LoginScreen {...({} as LoginProps)} />
        </ThemeProvider>,
      );
      expect(
        screen.getByRole("header", { name: "Beer Passport" }),
      ).toBeOnTheScreen();
      expect(screen.getByText(/Explore new beers/)).toBeOnTheScreen();
      expect(screen.queryByText("My stamps")).toBeNull();
      expect(
        StyleSheet.flatten(
          screen.getByRole("header", { name: "Beer Passport" }).props.style,
        ).color,
      ).toBe(themes[appearance].colors.title);
      expect(
        await screen.findByLabelText("Continue with Apple"),
      ).toBeOnTheScreen();
      const user = userEvent.setup();
      expect(
        screen.getByTestId("password-hidden-art", {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen();
      await user.press(screen.getByLabelText("Show password"));
      expect(
        screen.getByTestId("password-visible-art", {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(
        false,
      );
      await user.press(screen.getByLabelText("Hide password"));
      expect(
        screen.getByTestId("password-hidden-art", {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(
        true,
      );
      await user.press(screen.getByLabelText("Create an account"));
      expect(mockNavigate).toHaveBeenCalledWith("CreateNewAccount");
      await user.press(screen.getByLabelText("Recover password"));
      expect(screen.getByText("Reset your password")).toBeOnTheScreen();
    },
  );
});
