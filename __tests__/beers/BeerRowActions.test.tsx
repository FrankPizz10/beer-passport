import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render } from "@testing-library/react-native";
import {
  BeerRowActions,
  type BeerRowActivity,
} from "../../features/beers/BeerRowActions";
import { ThemeProvider } from "../../theme/ThemeProvider";

const mockSave =
  jest.fn<(input: { beerId: number; liked: boolean }) => Promise<void>>();
const mockRemove = jest.fn<(id: number) => Promise<void>>();
let mockWritePending = false;
jest.mock("../../features/beers/hooks", () => ({
  useSetUserBeer: () => ({ mutateAsync: mockSave }),
  useRemoveUserBeer: () => ({ mutateAsync: mockRemove }),
  useUserBeerWritePending: () => mockWritePending,
}));
jest.mock("../../monitoring/connectivity", () => ({
  useConnectivity: () => ({ isConnected: true, isInternetReachable: true }),
}));

function tree(activity: BeerRowActivity) {
  return (
    <ThemeProvider>
      <BeerRowActions
        beerId={7}
        name="Harbor Ale"
        activity={activity}
        source="search"
      />
    </ThemeProvider>
  );
}

beforeEach(() => {
  mockSave.mockReset().mockResolvedValue(undefined);
  mockRemove.mockReset().mockResolvedValue(undefined);
  mockWritePending = false;
});

it("creates a liked log for an untried beer and unlikes without removing the log", async () => {
  const screen = await render(
    tree({ tried: false, liked: false, ready: true }),
  );
  await fireEvent.press(screen.getByLabelText("Like Harbor Ale"));
  expect(mockSave).toHaveBeenLastCalledWith({ beerId: 7, liked: true });
  expect(mockRemove).not.toHaveBeenCalled();

  await screen.rerender(tree({ tried: true, liked: true, ready: true }));
  await fireEvent.press(screen.getByLabelText("Unlike Harbor Ale"));
  expect(mockSave).toHaveBeenLastCalledWith({ beerId: 7, liked: false });
  expect(mockRemove).not.toHaveBeenCalled();
});

it("tries without liking and removes the whole log when untried", async () => {
  const screen = await render(
    tree({ tried: false, liked: false, ready: true }),
  );
  await fireEvent.press(screen.getByLabelText("Try Harbor Ale"));
  expect(mockSave).toHaveBeenLastCalledWith({ beerId: 7, liked: false });
  await screen.rerender(tree({ tried: true, liked: true, ready: true }));
  await fireEvent.press(screen.getByLabelText("Remove Harbor Ale from Tried"));
  expect(mockRemove).toHaveBeenCalledWith(7);
});

it("blocks concurrent writes and retains the confirmed state after failure", async () => {
  let reject!: (error: Error) => void;
  mockSave.mockImplementationOnce(
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  const screen = await render(tree({ tried: true, liked: true, ready: true }));
  await fireEvent.press(screen.getByLabelText("Unlike Harbor Ale"));
  expect(
    screen.getByLabelText("Unlike Harbor Ale").props.accessibilityState,
  ).toMatchObject({
    selected: true,
    disabled: true,
    busy: true,
  });
  await fireEvent.press(screen.getByLabelText("Remove Harbor Ale from Tried"));
  expect(mockRemove).not.toHaveBeenCalled();
  await act(async () => reject(new Error("failed")));
  expect(screen.getByText("Couldn’t update. Try again.")).toBeTruthy();
  expect(
    screen.getByLabelText("Unlike Harbor Ale").props.accessibilityState,
  ).toMatchObject({
    selected: true,
    disabled: false,
  });
  mockWritePending = true;
  await screen.rerender(tree({ tried: true, liked: true, ready: true }));
  await fireEvent.press(screen.getByLabelText("Unlike Harbor Ale"));
  expect(mockSave).toHaveBeenCalledTimes(1);
});
