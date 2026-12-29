import React from "react";
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { NotificationsProps } from "../../app/navigationTypes";
import NotificationsScreen from "../../features/social/NotificationsScreen";
import {
  notificationArtwork,
  relativeUpdateTime,
} from "../../features/social/updatesApi";

const mockUpdates = jest.fn<() => Promise<unknown>>();
const mockRequests = jest.fn<() => Promise<unknown>>();
const mockRespond = jest.fn<(id: number, action: string) => Promise<unknown>>();
const mockMark = jest.fn(async (_ids: number[]) => {});
const mockNavigate = jest.fn();
let mockOffline = false;

jest.mock("../../api", () => ({ api: {} }));
jest.mock("../../api/auth", () => ({ useAuthUid: () => "seed-user" }));
jest.mock("../../monitoring/connectivity", () => ({
  useConnectivity: () => ({
    isConnected: !mockOffline,
    isInternetReachable: !mockOffline,
  }),
}));
jest.mock("../../features/social/updatesApi", () => ({
  ...jest.requireActual<typeof import("../../features/social/updatesApi")>(
    "../../features/social/updatesApi",
  ),
  getUpdates: () => mockUpdates(),
  getIncomingRequests: () => mockRequests(),
  respondToRequest: (id: number, action: string) => mockRespond(id, action),
}));
jest.mock("../../features/social/notificationHooks", () => ({
  markNotificationsViewed: (ids: number[]) => mockMark(ids),
  notificationKeys: {
    list: (uid: string) => ["list", uid],
    unread: (uid: string) => ["unread", uid],
  },
}));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));

const props = {} as NotificationsProps;
function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NotificationsScreen {...props} />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  jest.clearAllMocks();
  mockUpdates.mockReset();
  mockRequests.mockReset();
  mockRespond.mockReset();
  mockOffline = false;
  mockUpdates.mockResolvedValue([]);
  mockRequests.mockResolvedValue([]);
});

it("renders server updates, marks unread and routes known types safely", async () => {
  mockUpdates.mockResolvedValue([
    { id: 1, type: "BADGE_EARNED", message: "Badge earned", viewed: false },
    { id: 2, type: "NEW_FRIEND", message: "Friend update", viewed: true },
    {
      id: 3,
      type: "COLLECTION_COMPLETED",
      message: "Collection complete",
      viewed: true,
    },
    { id: 4, type: "UNKNOWN", message: "Unknown update", viewed: true },
  ]);
  const screen = await mount();
  expect(await screen.findByText("Badge earned")).toBeTruthy();
  expect(screen.getByText("Updates")).toBeTruthy();
  await waitFor(() => expect(mockMark).toHaveBeenCalledWith([1]));
  await fireEvent.press(screen.getByLabelText("Open friends"));
  expect(mockNavigate).toHaveBeenLastCalledWith("Friends");
  await fireEvent.press(screen.getByText("Badge earned"));
  expect(mockNavigate).toHaveBeenLastCalledWith("YourBadges");
  await fireEvent.press(screen.getByText("Friend update"));
  expect(mockNavigate).toHaveBeenLastCalledWith("Friends");
  await fireEvent.press(screen.getByText("Collection complete"));
  expect(mockNavigate).toHaveBeenLastCalledWith("AllCollections");
  const count = mockNavigate.mock.calls.length;
  await fireEvent.press(screen.getByText("Unknown update"));
  expect(mockNavigate).toHaveBeenCalledTimes(count);
});

it("keeps requests independent and handles pending, failure and confirmed resolution", async () => {
  const request = { requester_id: 7, requester: { id: 7, user_name: "Alex" } };
  mockRequests.mockResolvedValue([request]);
  let reject!: (reason: Error) => void;
  mockRespond.mockImplementationOnce(
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  const screen = await mount();
  expect(await screen.findByText("Alex")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Accept Alex’s request"));
  await waitFor(() =>
    expect(
      screen.getByLabelText("Decline Alex’s request").props.accessibilityState
        .disabled,
    ).toBe(true),
  );
  reject(new Error("offline"));
  expect(
    await screen.findByText("Couldn’t update this request. Please try again."),
  ).toBeTruthy();
  mockRespond.mockResolvedValueOnce({});
  mockRequests.mockResolvedValue([]);
  await fireEvent.press(screen.getByLabelText("Decline Alex’s request"));
  await waitFor(() => expect(screen.queryByText("Alex")).toBeNull());
  expect(mockRespond).toHaveBeenLastCalledWith(7, "decline");
});

it("shows retry and empty states independently", async () => {
  mockUpdates.mockRejectedValueOnce(new Error("unavailable"));
  const screen = await mount();
  expect(
    await screen.findByText("Updates aren’t available right now."),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByLabelText("Retry: Updates aren’t available right now."),
  );
  expect(await screen.findByText("You’re all caught up.")).toBeTruthy();
  expect(screen.queryByText("Follow requests")).toBeNull();
});

it("shows offline guidance without submitting requests", async () => {
  mockOffline = true;
  mockRequests.mockResolvedValue([
    { requester_id: 7, requester: { id: 7, user_name: "Alex" } },
  ]);
  const screen = await mount();
  expect(await screen.findByText("Alex")).toBeTruthy();
  expect(
    screen.getByText("You’re offline. Reconnect to refresh updates."),
  ).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Accept Alex’s request"));
  expect(mockRespond).not.toHaveBeenCalled();
});

it("uses safe artwork and only real timestamps", () => {
  expect(notificationArtwork("BADGE_EARNED")).toBe("badges");
  expect(notificationArtwork("NEW_FRIEND")).toBe("likes");
  expect(notificationArtwork("future type")).toBe("compass");
  expect(relativeUpdateTime("invalid", 1000)).toBeUndefined();
  expect(relativeUpdateTime("1970-01-01T00:00:00Z", 3600000)).toBe("1 hr ago");
});

it("accepts only after server confirmation and keeps other requests visible", async () => {
  const first = { requester_id: 7, requester: { id: 7, user_name: "Alex" } };
  const second = { requester_id: 8, requester: { id: 8, user_name: "Jamie" } };
  mockRequests.mockResolvedValue([first, second]);
  let complete!: (value: unknown) => void;
  mockRespond.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const screen = await mount();
  expect(await screen.findByText("Alex")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Accept Alex’s request"));
  expect(screen.getByText("Alex")).toBeTruthy();
  mockRequests.mockResolvedValue([second]);
  const { act } = await import("@testing-library/react-native");
  await act(async () => {
    complete({});
  });
  await waitFor(() => expect(screen.queryByText("Alex")).toBeNull());
  expect(screen.getByText("Jamie")).toBeTruthy();
  expect(mockRespond).toHaveBeenCalledWith(7, "approve");
});
