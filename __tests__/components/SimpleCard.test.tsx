/**
 * SimpleCard migration tests (P0.10): the component moved from the
 * legacy basicCard styles to the Card/AppText primitives. These
 * assertions pin its semantic surface role and preserved layout.
 */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, userEvent } from "@testing-library/react-native";
import React from "react";
import { Dimensions, StyleSheet } from "react-native";
import SimpleCard from "../../components/SimpleCard";
import { lightTheme } from "../../theme/theme";

afterEach(cleanup);

describe("SimpleCard", () => {
  it("renders the item name and reports presses with the item id", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <SimpleCard
        item={{ id: 7, name: "IPA Day" }}
        handleCardPress={onPress}
      />,
    );
    expect(screen.getByText("IPA Day")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByText("IPA Day"));
    expect(onPress).toHaveBeenCalledWith(7);
  });

  it("uses the themed surface and preserves basicCard layout", async () => {
    const screen = await render(
      <SimpleCard
        item={{ id: 1, name: "Stout Fest" }}
        handleCardPress={() => undefined}
      />,
    );
    const touchable = screen.getByText("Stout Fest").parent;
    const card = touchable?.parent;
    const style = StyleSheet.flatten(
      (card as { props: { style?: unknown } }).props.style as never,
    ) as Record<string, unknown>;
    // Card's default semantic role; layout and elevation stay unchanged.
    expect(style.backgroundColor).toBe(lightTheme.colors.surfaceMuted);
    expect(style.borderRadius).toBe(5);
    expect(style.padding).toBe(10);
    expect(style.shadowOpacity).toBe(0.5);
    expect(style.shadowRadius).toBe(5);
    // basicCard's local layout values, kept local in the migration.
    expect(style.margin).toBe(10);
    expect(style.minHeight).toBe(Dimensions.get("window").height / 15);
    // basicCardText: window-relative size, bold.
    const textStyle = StyleSheet.flatten(
      screen.getByText("Stout Fest").props.style as never,
    ) as Record<string, unknown>;
    expect(textStyle.fontSize).toBe(Dimensions.get("window").width * 0.05);
    expect(textStyle.fontWeight).toBe("bold");
  });
});
