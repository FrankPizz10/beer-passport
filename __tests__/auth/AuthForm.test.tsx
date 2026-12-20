import React from "react";
import { cleanup, render } from "@testing-library/react-native";
import { afterEach, describe, expect, it } from "@jest/globals";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { AuthField, AuthPage } from "../../features/auth/AuthForm";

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
    },
  );
});
