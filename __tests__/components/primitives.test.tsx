/**
 * Shared primitive contract tests (P0.10): variants resolve to
 * semantic token values, and the interaction/accessibility states
 * (disabled, loading) behave the way the version-gate screens
 * established. Style assertions use the light theme's values,
 * which the parity suite pins to the pre-P0.10 constants.
 */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, userEvent } from "@testing-library/react-native";
import React from "react";
import { StyleSheet } from "react-native";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { lightTheme } from "../../theme/theme";

afterEach(cleanup);

function flatStyle(element: { props: { style?: unknown } }) {
  return StyleSheet.flatten(element.props.style as never) as Record<
    string,
    unknown
  >;
}

describe("Button", () => {
  it("renders the primary variant with token colors and the 48pt target", async () => {
    const screen = await render(
      <Button
        variant="primary"
        label="Update now"
        onPress={() => undefined}
        accessibilityLabel="Update now"
      />,
    );
    const style = flatStyle(screen.getByLabelText("Update now"));
    expect(style.backgroundColor).toBe(lightTheme.colors.primary);
    expect(style.minHeight).toBe(48);
    expect(style.borderRadius).toBe(lightTheme.radii.md);
    const label = screen.getByText("Update now");
    expect(flatStyle(label).color).toBe(lightTheme.colors.primaryText);
    expect(flatStyle(label).fontWeight).toBe("bold");
    expect(label.props.maxFontSizeMultiplier).toBeUndefined();
  });

  it("renders highlight, danger, and ghost variants from their roles", async () => {
    const screen = await render(
      <>
        <Button
          variant="highlight"
          label="Sign in"
          onPress={() => undefined}
          accessibilityLabel="Sign in"
        />
        <Button
          variant="danger"
          label="Delete"
          onPress={() => undefined}
          accessibilityLabel="Delete"
        />
        <Button
          variant="ghost"
          label="Not now"
          onPress={() => undefined}
          accessibilityLabel="Not now"
        />
      </>,
    );
    expect(flatStyle(screen.getByLabelText("Sign in")).backgroundColor).toBe(
      lightTheme.colors.highlight,
    );
    expect(flatStyle(screen.getByLabelText("Delete")).backgroundColor).toBe(
      lightTheme.colors.danger,
    );
    const ghost = flatStyle(screen.getByLabelText("Not now"));
    expect(ghost.backgroundColor).toBeUndefined();
    expect(flatStyle(screen.getByText("Not now")).color).toBe(
      lightTheme.colors.title,
    );
    expect(flatStyle(screen.getByText("Not now")).fontWeight).toBe("600");
  });

  it("fires onPress when enabled", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <Button label="Go" onPress={onPress} accessibilityLabel="Go" />,
    );
    await userEvent.setup().press(screen.getByLabelText("Go"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("blocks presses and reports state when disabled", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <Button label="Go" onPress={onPress} accessibilityLabel="Go" disabled />,
    );
    const button = screen.getByLabelText("Go");
    expect(button.props.accessibilityState).toEqual({
      disabled: true,
      busy: false,
    });
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("exposes selected state and an activation hint", async () => {
    const screen = await render(
      <Button
        label="Following"
        onPress={() => undefined}
        accessibilityLabel="Following Alex"
        accessibilityHint="Removes Alex from your friends"
        selected
      />,
    );
    const button = screen.getByLabelText("Following Alex");
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityHint).toBe(
      "Removes Alex from your friends",
    );
    expect(button.props.accessibilityState).toEqual({
      disabled: false,
      busy: false,
      selected: true,
    });
    expect(flatStyle(button).minHeight).toBeGreaterThanOrEqual(48);
  });

  it("shows a spinner instead of the label and blocks presses while loading", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <Button
        label="Check again"
        onPress={onPress}
        accessibilityLabel="Check again"
        loading
        loadingAccessibilityLabel="Checking"
      />,
    );
    expect(screen.queryByText("Check again")).toBeNull();
    expect(screen.getByLabelText("Checking")).toBeOnTheScreen();
    const button = screen.getByLabelText("Checking");
    expect(button.props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("keeps its accessible label while loading when no loading label is supplied", async () => {
    const onPress = jest.fn();
    const screen = await render(
      <Button
        label="Check again"
        onPress={onPress}
        accessibilityLabel="Check again"
        loading
      />,
    );
    const button = screen.getByLabelText("Check again");
    expect(button).toBeOnTheScreen();
    expect(button.props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("AppText", () => {
  it("applies typography steps and defaults to primary text color", async () => {
    const screen = await render(
      <>
        <AppText variant="display">BEER PASSPORT</AppText>
        <AppText variant="body">Body copy</AppText>
      </>,
    );
    const display = flatStyle(screen.getByText("BEER PASSPORT"));
    expect(display.fontSize).toBe(28);
    expect(display.fontWeight).toBe("bold");
    expect(display.color).toBe(lightTheme.colors.textPrimary);
    const body = flatStyle(screen.getByText("Body copy"));
    expect(body.fontSize).toBe(16);
    expect(body.lineHeight).toBe(22);
  });

  it("resolves color roles and weight token keys", async () => {
    const screen = await render(
      <AppText color="danger" weight="semibold">
        Something failed
      </AppText>,
    );
    const style = flatStyle(screen.getByText("Something failed"));
    expect(style.color).toBe(lightTheme.colors.danger);
    expect(style.fontWeight).toBe("600");
  });
});

describe("Card", () => {
  it("defaults reproduce the legacy basicCard treatment", async () => {
    const screen = await render(
      <Card>
        <AppText>Card body</AppText>
      </Card>,
    );
    const card = screen.getByText("Card body").parent;
    expect(card).not.toBeNull();
    const style = flatStyle(card as never);
    expect(style.backgroundColor).toBe(lightTheme.colors.surfaceMuted);
    expect(style.borderRadius).toBe(5);
    expect(style.padding).toBe(10);
    expect(style.shadowColor).toBe("black");
    expect(style.shadowOpacity).toBe(0.5);
    expect(style.shadowRadius).toBe(5);
  });

  it("surface + raised matches the floating banner treatment", async () => {
    const screen = await render(
      <Card color="surface" elevation="raised" radius="lg" padding="xl">
        <AppText>Banner body</AppText>
      </Card>,
    );
    const card = screen.getByText("Banner body").parent;
    const style = flatStyle(card as never);
    expect(style.backgroundColor).toBe(lightTheme.colors.surface);
    expect(style.borderRadius).toBe(12);
    expect(style.padding).toBe(16);
    expect(style.shadowOpacity).toBe(0.2);
    expect(style.elevation).toBe(4);
  });
});
