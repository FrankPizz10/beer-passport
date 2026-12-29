import React from "react";
import { ScrollView } from "react-native";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { YourBeersProps } from "../../app/navigationTypes";
import { ThemeProvider } from "../../theme/ThemeProvider";
import YourBeersScreen from "../../features/library/YourBeersScreen";

const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
const mockRetry = jest.fn();
const longBeerName = "A Very Long Harbor Brewery Anniversary Imperial Stout";
const mockTriedQuery: {
  data: { id: number; name: string; brewery: { name: string } }[] | undefined;
  isPending: boolean;
  isPaused: boolean;
  isError: boolean;
  isSuccess: boolean;
  refetch: typeof mockRetry;
} = {
  data: [
    {
      id: 1,
      name: longBeerName,
      brewery: { name: "Harbor Brewing Company" },
    },
  ],
  isPending: false,
  isPaused: false,
  isError: false,
  isSuccess: true,
  refetch: mockRetry,
};
const mockLikedQuery = {
  data: [] as { id: number; name: string }[] | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  isSuccess: true,
  refetch: mockRetry,
};
const mockProfile = {
  status: "loaded" as "loaded" | "error" | "loading",
  profile: { id: 20 },
  message: "Profile unavailable.",
};

jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: mockNavigate, setParams: mockSetParams }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({ profile: mockProfile, retryProfile: mockRetry }),
}));
jest.mock("../../features/library/useYourBeers", () => ({
  useYourBeers: () => ({
    triedQuery: mockTriedQuery,
    likedQuery: mockLikedQuery,
    triedBeers: mockTriedQuery.data,
    likedBeers: mockLikedQuery.data,
  }),
}));
jest.mock("../../features/library/PassportCollectionsSections", () => ({
  PassportCollectionsSections: () => null,
}));

const props = {} as YourBeersProps;

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.status = "loaded";
  mockTriedQuery.data = [
    { id: 1, name: longBeerName, brewery: { name: "Harbor Brewing Company" } },
  ];
  mockTriedQuery.isPending = false;
  mockTriedQuery.isPaused = false;
  mockTriedQuery.isError = false;
  mockTriedQuery.isSuccess = true;
  mockLikedQuery.data = [];
  mockLikedQuery.isPending = false;
  mockLikedQuery.isPaused = false;
  mockLikedQuery.isError = false;
  mockLikedQuery.isSuccess = true;
});

it("keeps long beer and brewery names fully readable", async () => {
  await render(<YourBeersScreen {...props} />);

  expect(screen.getByText(longBeerName).props.numberOfLines).toBeUndefined();
  expect(
    screen.getByText("Harbor Brewing Company").props.numberOfLines,
  ).toBeUndefined();
});

it("shows a retryable offline state for the selected Passport list", async () => {
  mockTriedQuery.data = undefined;
  mockTriedQuery.isPending = true;
  mockTriedQuery.isPaused = true;
  await render(<YourBeersScreen {...props} />);

  expect(
    screen.getByText(
      "Your tried beers could not be loaded. Check your connection and try again.",
    ),
  ).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Retry loading tried beers"));
  expect(mockRetry).toHaveBeenCalledTimes(1);
});

it("opens the requested Likes section and updates the route when switching", async () => {
  const likedProps = {
    route: { params: { section: "liked" } },
  } as YourBeersProps;
  await render(<YourBeersScreen {...likedProps} />);
  expect(
    screen.getByRole("tab", { name: /Likes/ }).props.accessibilityState
      .selected,
  ).toBe(true);
  fireEvent.press(screen.getByRole("tab", { name: /Tried/ }));
  expect(mockSetParams).toHaveBeenCalledWith({ section: "tried" });
});

it("waits for both layouts before scrolling and uses updated positions after relayout", async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
  await render(<YourBeersScreen {...props} />);
  const tabs = screen.getByLabelText("Passport beer collections");
  const list = screen.getByTestId("passport-beer-list");

  await fireEvent.press(screen.getByRole("tab", { name: /Likes/ }));
  expect(scrollTo).not.toHaveBeenCalled();
  await fireEvent(list, "layout", { nativeEvent: { layout: { y: 600 } } });
  expect(scrollTo).not.toHaveBeenCalled();
  await fireEvent(tabs, "layout", { nativeEvent: { layout: { height: 60 } } });
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 540, animated: true });

  await fireEvent(list, "layout", { nativeEvent: { layout: { y: 840 } } });
  await fireEvent(tabs, "layout", { nativeEvent: { layout: { height: 72 } } });
  await fireEvent.press(screen.getByRole("tab", { name: /Tried/ }));
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 768, animated: true });
  expect(scrollTo).toHaveBeenCalledTimes(2);
  scrollTo.mockRestore();
});

it("uses the approved paper plane and preserves the selected list across appearance changes", async () => {
  const view = await render(
    <ThemeProvider appearance="light">
      <YourBeersScreen {...props} />
    </ThemeProvider>,
  );
  expect(screen.getByText("My passport")).toBeTruthy();
  expect(screen.getByTestId("passport-artwork-plane").props.source).toBe(
    require("../../assets/heritage/passport/plane-day.png"),
  );
  expect(screen.getByText("Tried beers")).toBeTruthy();
  await view.rerender(
    <ThemeProvider appearance="dark">
      <YourBeersScreen {...props} />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("passport-artwork-plane").props.source).toBe(
    require("../../assets/heritage/passport/plane-night.png"),
  );
  expect(screen.getByText("Tried beers")).toBeTruthy();
});
