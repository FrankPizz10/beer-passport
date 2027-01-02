import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Button } from "../../components/Button";
import { BeerActionToggle } from "../../features/beers/BeerActionToggle";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { themes } from "../../theme/theme";

describe.each(["light", "dark"] as const)("Heritage %s actions", (mode) => {
  const { colors } = themes[mode];
  it("shows a primary action boundary and readable label", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <ThemeProvider appearance={mode}>
        <Button
          label="Continue"
          accessibilityLabel="Continue"
          onPress={onPress}
          variant="highlight"
        />
      </ThemeProvider>,
    );
    const button = screen.getByRole("button", { name: "Continue" });
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({
      backgroundColor: colors.highlight,
      borderColor: colors.actionBorder,
      borderWidth: 1,
    });
    expect(
      StyleSheet.flatten(screen.getByText("Continue").props.style).color,
    ).toBe(colors.highlightText);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("preserves disabled and busy actions", async () => {
    const onPress = jest.fn();
    const button = (disabled: boolean, loading = false) => (
      <ThemeProvider appearance={mode}>
        <Button
          label="Continue"
          accessibilityLabel="Continue"
          onPress={onPress}
          variant="highlight"
          disabled={disabled}
          loading={loading}
        />
      </ThemeProvider>
    );
    const screen = await render(button(false));
    await screen.rerender(button(true));
    const disabled = screen.getByRole("button", { name: "Continue" });
    expect(StyleSheet.flatten(disabled.props.style).opacity).toBe(0.55);
    await fireEvent.press(disabled);
    expect(onPress).not.toHaveBeenCalled();
    await screen.rerender(button(false, true));
    expect(
      screen.getByRole("button", { name: "Continue" }).props.accessibilityState,
    ).toMatchObject({ disabled: true, busy: true });
  });

  it.each(["tried", "liked"] as const)(
    "preserves %s selection and interaction",
    async (kind) => {
      const onPress = jest.fn();
      const element = (selected: boolean, disabled = false) => (
        <ThemeProvider appearance={mode}>
          <BeerActionToggle
            kind={kind}
            selected={selected}
            disabled={disabled}
            loading={false}
            onPress={onPress}
            accessibilityLabel={kind}
          />
        </ThemeProvider>
      );
      const screen = await render(element(false));
      const label = kind === "tried" ? "Try" : "Like";
      const selectedLabel = kind === "tried" ? "Tried" : "Liked";
      expect(screen.getByText(label)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: kind }));
      expect(onPress).toHaveBeenCalledTimes(1);
      await screen.rerender(element(true));
      const button = screen.getByRole("button", { name: kind });
      expect(button.props.accessibilityState.selected).toBe(true);
      expect(screen.getByText(selectedLabel)).toBeTruthy();
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({
        backgroundColor:
          kind === "tried" ? colors.triedActionFill : colors.likedActionFill,
      });
      await screen.rerender(element(true, true));
      await fireEvent.press(screen.getByRole("button", { name: kind }));
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
});
