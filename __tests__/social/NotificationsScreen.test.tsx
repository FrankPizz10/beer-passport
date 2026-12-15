import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { cleanup, render, waitFor } from "@testing-library/react-native";
import React, { useEffect as mockUseEffect } from "react";
import type { NotificationsProps } from "../../app/navigationTypes";
import NotificationsScreen from "../../features/social/NotificationsScreen";

const mockFetchNotifications = jest.fn<() => Promise<unknown>>();
const mockMark = jest.fn(async (_ids: number[]) => {});
const mockInvalidate = jest.fn(async (_options: { queryKey: string[] }) => {});
const mockClient = { invalidateQueries: mockInvalidate };

jest.mock("../../api/legacyRequests", () => ({
  fetchNotifications: () => mockFetchNotifications(),
}));
jest.mock("../../api/auth", () => ({ useAuthUid: () => "seed-user" }));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => mockClient,
}));
jest.mock("../../features/social/notificationHooks", () => ({
  markNotificationsViewed: (ids: number[]) => mockMark(ids),
  notificationKeys: { unread: (uid: string) => ["unread", uid] },
}));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({}),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));

afterEach(cleanup);
beforeEach(() => {
  jest.clearAllMocks();
});

const props = {} as NotificationsProps;

it("marks only unread notifications in the loaded Updates list", async () => {
  mockFetchNotifications.mockResolvedValue([
    { id: 1, message: "New update", viewed: false },
    { id: 2, message: "Previous update", viewed: true },
  ]);
  const screen = await render(<NotificationsScreen {...props} />);
  expect(await screen.findByText("New update")).toBeTruthy();
  await waitFor(() => expect(mockMark).toHaveBeenCalledWith([1]));
  expect(mockInvalidate).toHaveBeenCalledWith({
    queryKey: ["unread", "seed-user"],
  });
});

it("keeps the list available and the badge server-backed when marking fails", async () => {
  mockFetchNotifications.mockResolvedValue([
    { id: 3, message: "Pending update", viewed: false },
  ]);
  mockMark.mockRejectedValueOnce(new Error("offline"));
  const screen = await render(<NotificationsScreen {...props} />);

  expect(await screen.findByText("Pending update")).toBeTruthy();
  expect(mockMark).toHaveBeenCalledWith([3]);
  expect(mockInvalidate).not.toHaveBeenCalled();
});
