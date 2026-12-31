import React from "react";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import { StyleSheet, useColorScheme } from "react-native";
import { AppErrorBoundary } from "../../monitoring/ErrorBoundary";
import { themes } from "../../theme/theme";

jest.mock("react-native", () =>
  Object.create(
    jest.requireActual<typeof import("react-native")>("react-native"),
    {
      useColorScheme: { value: jest.fn(), enumerable: true },
    },
  ),
);
jest.mock("../../monitoring/index", () => ({
  monitoring: { reportError: jest.fn() },
}));

afterEach(() => {
  jest.restoreAllMocks();
});

describe.each(["light", "dark"] as const)(
  "boundary in %s appearance",
  (mode) => {
    it("renders and retries without a theme provider", async () => {
      jest.mocked(useColorScheme).mockReturnValue(mode);
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      let fail = true;
      function Child() {
        if (fail) throw new Error("Test render failure");
        return null;
      }
      const screen = await render(
        <AppErrorBoundary boundaryName="test">
          <Child />
        </AppErrorBoundary>,
      );
      const title = screen.getByRole("header", {
        name: "Something went wrong",
      });
      expect(StyleSheet.flatten(title.props.style).color).toBe(
        themes[mode].colors.title,
      );
      const retry = screen.getByRole("button", { name: "Try again" });
      expect(StyleSheet.flatten(retry.props.style)).toMatchObject({
        backgroundColor: themes[mode].colors.highlight,
        borderColor: themes[mode].colors.actionBorder,
      });
      fail = false;
      await fireEvent.press(retry);
      expect(screen.queryByText("Something went wrong")).toBeNull();
    });
  },
);
