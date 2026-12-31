import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Button } from "../../components/Button";
import {
  responsiveControlRowStyle,
  shouldStackControls,
} from "../../components/ResponsiveControlRow";
import { BeerActionToggle } from "../../features/beers/BeerActionToggle";

describe("Heritage text and touch targets", () => {
  it.each([
    [1, 375, false],
    [1.3, 375, true],
    [1.3, 440, false],
    [2, 440, true],
    [3, 375, true],
  ])("adapts at scale %s and width %s", (scale, width, stacked) => {
    expect(shouldStackControls(scale, width)).toBe(stacked);
    expect(
      StyleSheet.flatten(responsiveControlRowStyle(scale, width)),
    ).toMatchObject({
      flexDirection: stacked ? "column" : "row",
    });
  });

  it("allows shared button text to scale and exposes its busy state", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <Button label="Confirm" accessibilityLabel="Confirm" onPress={onPress} />,
    );
    expect(
      screen.getByText("Confirm").props.maxFontSizeMultiplier,
    ).toBeUndefined();
    expect(
      StyleSheet.flatten(
        screen.getByRole("button", { name: "Confirm" }).props.style,
      ).minHeight,
    ).toBe(48);
    await screen.rerender(
      <Button
        label="Confirm"
        accessibilityLabel="Confirm"
        onPress={onPress}
        loading
      />,
    );
    const button = screen.getByRole("button", { name: "Confirm" });
    expect(button.props.accessibilityState).toMatchObject({
      busy: true,
      disabled: true,
    });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("keeps compact beer actions independently accessible with 48pt targets", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <BeerActionToggle
        kind="liked"
        selected
        disabled={false}
        loading={false}
        compact
        accessibilityLabel="Unlike Harbor Ale"
        onPress={onPress}
      />,
    );
    const button = screen.getByRole("button", { name: "Unlike Harbor Ale" });
    expect(button.props.accessibilityState).toMatchObject({
      selected: true,
      disabled: false,
      busy: false,
    });
    // Pressable styles are resolved by the native renderer.
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
