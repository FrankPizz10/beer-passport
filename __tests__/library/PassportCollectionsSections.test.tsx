import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { PassportCollectionsSections } from "../../features/library/PassportCollectionsSections";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const mockCollections = {
  data: [] as { id: number; name: string }[] | undefined,
  isPending: false,
  isFetching: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
const mockBadges = {
  data: [] as
    | {
        id: string;
        earned: boolean;
        progress: number;
        collection: { id: number; name: string };
      }[]
    | undefined,
  isPending: false,
  isFetching: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
jest.mock("../../features/collections/hooks", () => ({
  useCollections: () => mockCollections,
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => mockBadges,
}));

beforeEach(() => {
  mockCollections.data = [];
  mockBadges.data = [];
  mockCollections.isError = false;
  mockBadges.isError = false;
  mockCollections.isPending =
    mockCollections.isFetching =
    mockCollections.isPaused =
      false;
  mockBadges.isPending = mockBadges.isFetching = mockBadges.isPaused = false;
  mockCollections.refetch.mockClear();
  mockBadges.refetch.mockClear();
});

it("offers retries for paused initial requests without claiming empty results", async () => {
  mockCollections.data = mockBadges.data = undefined;
  mockCollections.isPending = mockBadges.isPending = true;
  mockCollections.isPaused = mockBadges.isPaused = true;
  await render(<PassportCollectionsSections onCollectionPress={jest.fn()} />);
  expect(
    screen.queryByText(
      /Loading (your collections|passport stamps|collection progress)/,
    ),
  ).toBeNull();
  expect(
    screen.getByText(/collections are waiting for a connection/i),
  ).toBeTruthy();
  expect(
    screen.getByText(/passport stamps are waiting for a connection/i),
  ).toBeTruthy();
  expect(
    screen.queryByText("There are no collections available yet."),
  ).toBeNull();
  await fireEvent.press(
    screen.getByLabelText("Retry loading Passport collections"),
  );
  await fireEvent.press(screen.getByLabelText("Retry loading Passport stamps"));
  expect(mockCollections.refetch).toHaveBeenCalledTimes(1);
  expect(mockBadges.refetch).toHaveBeenCalledTimes(1);
});

it("shows loading only for active initial requests and retries unavailable progress", async () => {
  mockCollections.data = [{ id: 1, name: "Trail" }];
  mockBadges.data = undefined;
  mockBadges.isPending = mockBadges.isFetching = true;
  const view = await render(
    <PassportCollectionsSections onCollectionPress={jest.fn()} />,
  );
  expect(screen.getByText("Loading collection progress…")).toBeTruthy();
  expect(screen.getByText("Loading passport stamps…")).toBeTruthy();
  mockBadges.isFetching = false;
  mockBadges.isPaused = true;
  await view.rerender(
    <PassportCollectionsSections onCollectionPress={jest.fn()} />,
  );
  expect(
    screen.getByText(/collection progress is waiting for a connection/i),
  ).toBeTruthy();
  expect(screen.queryByText("Not started")).toBeNull();
  await fireEvent.press(
    screen.getByLabelText("Retry loading Passport collection progress"),
  );
  expect(mockBadges.refetch).toHaveBeenCalledTimes(1);
});

it("keeps cached server results during a paused refresh", async () => {
  mockCollections.data = [{ id: 1, name: "Trail" }];
  mockBadges.data = [
    {
      id: "1",
      earned: false,
      progress: 0.5,
      collection: { id: 1, name: "Trail" },
    },
  ];
  mockCollections.isPaused = mockBadges.isPaused = true;
  await render(<PassportCollectionsSections onCollectionPress={jest.fn()} />);
  expect(screen.getByText("50%")).toBeTruthy();
});

it("shows collection loading during an active initial request and retries errors", async () => {
  mockCollections.data = undefined;
  mockCollections.isPending = mockCollections.isFetching = true;
  const view = await render(
    <PassportCollectionsSections onCollectionPress={jest.fn()} />,
  );
  expect(screen.getByText("Loading your collections…")).toBeTruthy();
  mockCollections.isPending = mockCollections.isFetching = false;
  mockCollections.isError = true;
  await view.rerender(
    <PassportCollectionsSections onCollectionPress={jest.fn()} />,
  );
  await fireEvent.press(
    screen.getByLabelText("Retry loading Passport collections"),
  );
  expect(mockCollections.refetch).toHaveBeenCalledTimes(1);
});

it("shows a zero-progress server row and separates earned badges", async () => {
  mockCollections.data = [
    { id: 1, name: "Trail" },
    { id: 2, name: "Coast" },
  ];
  mockBadges.data = [
    {
      id: "1",
      earned: false,
      progress: 0,
      collection: { id: 1, name: "Trail" },
    },
    {
      id: "2",
      earned: true,
      progress: 1,
      collection: { id: 2, name: "Coast" },
    },
  ];
  const onPress = jest.fn();
  await render(<PassportCollectionsSections onCollectionPress={onPress} />);
  expect(screen.getByText("0%")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Open Trail, in progress, 0%"));
  expect(onPress).toHaveBeenCalledWith(1);
  expect(
    screen.getByLabelText("View earned Coast passport stamp"),
  ).toBeTruthy();
});

it("does not claim an empty catalog is completed", async () => {
  await render(<PassportCollectionsSections onCollectionPress={jest.fn()} />);
  expect(
    screen.getByText("There are no collections available yet."),
  ).toBeTruthy();
});

it("offers retry without presenting unavailable progress as empty", async () => {
  mockCollections.data = [{ id: 1, name: "Trail" }];
  mockBadges.data = undefined;
  mockBadges.isError = true;
  await render(<PassportCollectionsSections onCollectionPress={jest.fn()} />);
  expect(screen.queryByText("Not started")).toBeNull();
  expect(
    screen.queryByText(
      "Complete a collection to earn your first passport stamp.",
    ),
  ).toBeNull();
  await fireEvent.press(
    screen.getByLabelText("Retry loading Passport collection progress"),
  );
  expect(mockBadges.refetch).toHaveBeenCalled();
});

it("keeps unearned 100% progress below completion and renders only confirmed stamps in each appearance", async () => {
  mockCollections.data = [
    { id: 1, name: "Trail" },
    { id: 2, name: "Coast" },
    { id: 3, name: "Harbor" },
  ];
  mockBadges.data = [
    {
      id: "1",
      earned: false,
      progress: 0.999,
      collection: { id: 1, name: "Trail" },
    },
    {
      id: "2",
      earned: true,
      progress: 1,
      collection: { id: 2, name: "Coast" },
    },
  ];
  const onPress = jest.fn();
  const view = await render(
    <ThemeProvider appearance="light">
      <PassportCollectionsSections onCollectionPress={onPress} />
    </ThemeProvider>,
  );
  expect(screen.getByText("99%")).toBeTruthy();
  expect(screen.getByLabelText("Open Harbor, not started")).toBeTruthy();
  expect(screen.getByText("Passport stamps")).toBeTruthy();
  expect(screen.getAllByTestId("passport-artwork-stamp")).toHaveLength(1);
  expect(screen.getByTestId("passport-artwork-stamp").props.source).toBe(
    require("../../assets/heritage/passport/stamp-day.png"),
  );
  await fireEvent.press(
    screen.getByLabelText("View earned Coast passport stamp"),
  );
  expect(onPress).toHaveBeenCalledWith(2);
  await view.rerender(
    <ThemeProvider appearance="dark">
      <PassportCollectionsSections onCollectionPress={onPress} />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("passport-artwork-stamp").props.source).toBe(
    require("../../assets/heritage/passport/stamp-night.png"),
  );
});
