import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { DiscoverCollections } from "../../features/search/DiscoverCollections";
import { ThemeProvider } from "../../theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const mockCollections = {
  data: [{ id: 4, name: "Harbor", description: "Coastal beers" }] as
    { id: number; name: string; description: string }[] | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
const mockBadges = {
  data: [{ collection: { id: 4 }, earned: false, progress: 0.999 }],
  isSuccess: true,
  isPending: false,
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

const openCollection = jest.fn();
const openAll = jest.fn();
const content = (appearance: "light" | "dark") => (
  <ThemeProvider appearance={appearance}>
    <DiscoverCollections openCollection={openCollection} openAll={openAll} />
  </ThemeProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  mockCollections.data = [
    { id: 4, name: "Harbor", description: "Coastal beers" },
  ];
  mockCollections.isPending = false;
  mockCollections.isPaused = false;
  mockCollections.isError = false;
  mockBadges.isSuccess = true;
  mockBadges.isError = false;
  mockBadges.isPaused = false;
  mockBadges.data[0].earned = false;
  mockBadges.data[0].progress = 0.999;
});

it("shows only server-confirmed completion in both appearances", async () => {
  const view = await render(content("light"));
  expect(screen.getByLabelText("Open Harbor collection, 99%")).toBeTruthy();
  mockBadges.data[0].earned = true;
  await view.rerender(content("dark"));
  await fireEvent.press(screen.getByLabelText("Open Harbor collection, 100%"));
  expect(openCollection).toHaveBeenCalledWith(4);
  await fireEvent.press(
    screen.getByLabelText("Browse all available collections"),
  );
  expect(openAll).toHaveBeenCalled();
});

it("hides progress on a failed read and offers a retry", async () => {
  mockBadges.isError = true;
  await render(content("dark"));
  expect(screen.queryByLabelText("Collection progress")).toBeNull();
  expect(screen.getByLabelText("Open Harbor collection")).toBeTruthy();
  await fireEvent.press(
    screen.getByLabelText("Retry Discover collection progress"),
  );
  expect(mockBadges.refetch).toHaveBeenCalled();
});

it("handles loading, offline and failed catalog reads", async () => {
  mockCollections.data = undefined;
  mockCollections.isPending = true;
  const view = await render(content("light"));
  expect(screen.getByLabelText("Loading collections")).toBeTruthy();
  mockCollections.isPaused = true;
  await view.rerender(content("light"));
  expect(
    screen.getByText("Collections are waiting for a connection."),
  ).toBeTruthy();
  mockCollections.isPending = false;
  mockCollections.isPaused = false;
  mockCollections.isError = true;
  await view.rerender(content("light"));
  await fireEvent.press(screen.getByLabelText("Retry Discover collections"));
  expect(mockCollections.refetch).toHaveBeenCalled();
});
