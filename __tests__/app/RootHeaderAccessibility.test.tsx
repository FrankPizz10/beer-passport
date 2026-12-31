import React from "react";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { Pressable, StyleSheet } from "react-native";
import { StackScreenHeader } from "../../components/StackScreenHeader";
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
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

afterEach(() => {
  cleanup();
  mockFontScale = 1;
});

describe("shared navigation header", () => {
  it.each([1, 1.3, 2])(
    "keeps the route title and Back reachable at %s text scale",
    async (scale) => {
      mockFontScale = scale;
      const onBack = jest.fn();
      const screen = await render(
        <ThemeProvider appearance="light">
          <StackScreenHeader
            title="Beer details"
            backLabel="Back to Discover"
            onBack={onBack}
          />
        </ThemeProvider>,
      );
      const row = screen.getByTestId("header-navigation-row");
      expect(StyleSheet.flatten(row.props.style).flexDirection).toBe(
        scale >= 1.5 ? "column" : "row",
      );
      const title = screen.getByRole("header", { name: "Beer details" });
      expect(title.props.maxFontSizeMultiplier).toBeUndefined();
      expect(title.props.numberOfLines).toBe(scale >= 1.5 ? 2 : undefined);
      expect(title.props.adjustsFontSizeToFit).toBe(scale >= 1.5);
      expect(StyleSheet.flatten(title.props.style).fontFamily).toBe("Fraunces");
      const back = screen.getByRole("button", { name: "Back to Discover" });
      expect(StyleSheet.flatten(back.props.style)).toMatchObject({
        minWidth: 48,
        minHeight: 48,
      });
      await fireEvent.press(back);
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(screen.getAllByRole("button")).toHaveLength(1);
    },
  );

  it("supports one right action alongside Back", async () => {
    const onShare = jest.fn();
    const screen = await render(
      <StackScreenHeader
        title="Beer details"
        backLabel="Go back"
        onBack={jest.fn()}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share beer"
            onPress={onShare}
          />
        }
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
    await fireEvent.press(screen.getByRole("button", { name: "Share beer" }));
    expect(onShare).toHaveBeenCalledTimes(1);
  });
});
