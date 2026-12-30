import React, { useState } from "react";
import { expect, it, jest } from "@jest/globals";
import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import {
  ReadFeedback,
  SharedState,
  StateSkeleton,
  readPresentation,
} from "../../components/SharedState";
import { ConfirmationDialog } from "../../components/ConfirmationDialog";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { themes } from "../../theme/theme";

const initial = {
  data: undefined,
  isPending: true,
  isPaused: false,
  isError: false,
  isFetching: true,
};

it("keeps confirmed data through repeated refresh failures and a successful retry", async () => {
  function Fixture() {
    const [attempt, setAttempt] = useState(0);
    const query = {
      ...initial,
      data: ["confirmed"],
      isPending: false,
      isFetching: false,
      isError: attempt < 2,
    };
    return (
      <>
        <ReadFeedback
          query={query}
          label="entries"
          onRetry={() => setAttempt((n) => n + 1)}
        />
        <SharedState
          kind="empty"
          title={query.data[0]!}
          detail="Saved result"
        />
      </>
    );
  }
  const screen = await render(<Fixture />);
  expect(screen.getByText("Couldn’t refresh")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Retry refresh"));
  expect(screen.getByText("confirmed")).toBeTruthy();
  expect(screen.getByText("Couldn’t refresh")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Retry refresh"));
  expect(screen.queryByText("Couldn’t refresh")).toBeNull();
  expect(screen.getByText("confirmed")).toBeTruthy();
});

it("distinguishes initial offline, failed and empty reads", async () => {
  const retry = jest.fn();
  const screen = await render(
    <ReadFeedback
      query={{ ...initial, isPaused: true }}
      label="entries"
      onRetry={retry}
    />,
  );
  expect(screen.getByText("You’re offline")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Retry loading entries"));
  expect(retry).toHaveBeenCalledTimes(1);
  await screen.rerender(
    <ReadFeedback
      query={{ ...initial, isPending: false, isError: true, isFetching: false }}
      label="entries"
      onRetry={retry}
    />,
  );
  expect(screen.getByText("Couldn’t load entries")).toBeTruthy();
  expect(readPresentation({ ...initial, data: [], isPending: false })).toEqual({
    content: true,
    issue: undefined,
    loading: false,
  });
});

it.each(["light", "dark"] as const)(
  "uses %s semantic colors and artwork",
  async (mode) => {
    const screen = await render(
      <ThemeProvider appearance={mode}>
        <SharedState
          kind="offline"
          title="Offline"
          detail="Reconnect to retry."
        />
      </ThemeProvider>,
    );
    expect(
      StyleSheet.flatten(screen.getByText("Offline").props.style).color,
    ).toBe(themes[mode].colors.title);
    expect(
      screen.getByTestId("shared-artwork-offline", {
        includeHiddenElements: true,
      }).props.source,
    ).toEqual(
      mode === "light"
        ? require("../../assets/heritage/shared-states/ss03-day.png")
        : require("../../assets/heritage/shared-states/ss03-night.png"),
    );
  },
);

it("keeps skeletons still when reduced motion is enabled", async () => {
  const reduced = jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(true);
  const loop = jest.spyOn(Animated, "loop");
  const screen = await render(<StateSkeleton label="Loading entries" />);
  expect(screen.getByLabelText("Loading entries")).toBeTruthy();
  expect(loop).not.toHaveBeenCalled();
  reduced.mockRestore();
  loop.mockRestore();
});

it("guards destructive confirmation and cancellation while submitting", async () => {
  const confirm = jest.fn();
  const cancel = jest.fn();
  const dialog = (busy: boolean) => (
    <ConfirmationDialog
      visible
      title="Delete account?"
      detail="This is permanent."
      destructive
      busy={busy}
      onCancel={cancel}
      onConfirm={confirm}
    />
  );
  const screen = await render(dialog(false));
  await fireEvent.press(screen.getByLabelText("Cancel Delete account?"));
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(confirm).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Confirm"));
  expect(confirm).toHaveBeenCalledTimes(1);
  await screen.rerender(dialog(true));
  await fireEvent.press(screen.getByLabelText("Confirm"));
  await fireEvent.press(screen.getByLabelText("Cancel Delete account?"));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(cancel).toHaveBeenCalledTimes(1);
});
