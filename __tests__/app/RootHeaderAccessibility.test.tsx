import React from "react";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { CustomHeader, CustomHeaderWithBack } from "../../app/RootNavigator";
import { ThemeProvider } from "../../theme/ThemeProvider";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({
    width: 390,
    height: 844,
    fontScale: mockFontScale,
    scale: 3,
  }),
}));
jest.mock("expo-device", () => ({ isDevice: false }));
jest.mock("@expo/vector-icons", () => ({ AntDesign: () => null }));
jest.mock("../../features/auth/LoginScreen", () => () => null);
jest.mock("../../features/auth/CompleteProfile", () => () => null);
jest.mock("../../features/auth/CreateNewAccount", () => () => null);
jest.mock("../../features/home/BottomTabNavigator", () => ({
  BottomTabNavigator: () => null,
}));
jest.mock("../../auth/AuthContext", () => ({
  __esModule: true,
  default: null,
}));
jest.mock("../../deepLinks/coordinator", () => ({ deepLinkCoordinator: {} }));

afterEach(() => {
  cleanup();
  mockFontScale = 1;
});

describe("shared navigation header", () => {
  it.each([1, 1.3, 2])(
    "keeps the title and Back reachable at %s text scale",
    async (scale) => {
      mockFontScale = scale;
      const onBack = jest.fn();
      const screen = await render(
        <ThemeProvider appearance="light">
          <CustomHeaderWithBack onBack={onBack} />
        </ThemeProvider>,
      );
      const row = screen.getByTestId("header-navigation-row");
      expect(StyleSheet.flatten(row.props.style).flexDirection).toBe(
        scale >= 1.5 ? "column" : "row",
      );
      const title = screen.getByRole("header", { name: "BEER PASSPORT" });
      expect(title.props.maxFontSizeMultiplier).toBeUndefined();
      expect(title.props.numberOfLines).toBeUndefined();
      const back = screen.getByRole("button", { name: "Go back" });
      expect(StyleSheet.flatten(back.props.style)).toMatchObject({
        minWidth: 48,
        minHeight: 48,
      });
      await fireEvent.press(back);
      expect(onBack).toHaveBeenCalledTimes(1);
    },
  );

  it("allows the standalone wordmark to wrap and scale", async () => {
    const screen = await render(<CustomHeader />);
    const title = screen.getByRole("header", { name: "BEER PASSPORT" });
    expect(title.props.maxFontSizeMultiplier).toBeUndefined();
    expect(title.props.numberOfLines).toBeUndefined();
  });
});
