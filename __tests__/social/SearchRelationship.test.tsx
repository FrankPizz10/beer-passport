import React from "react";
import { expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { SearchRelationship } from "../../features/social/SearchRelationship";
import { getFriendStatus as mockGetFriendStatus } from "../../features/social/api";
import { addFriend, removeFriend } from "../../api/legacyRequests";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../features/social/api", () => ({ getFriendStatus: jest.fn() }));
jest.mock("../../features/social/friendStatusHooks", () => ({
  useFriendStatusReader: () => ({
    read: mockGetFriendStatus,
    confirm: mockConfirm,
  }),
}));
jest.mock("../../api/legacyRequests", () => ({
  addFriend: jest.fn(),
  removeFriend: jest.fn(),
}));
jest.mock("../../features/social/relationshipHooks", () => ({
  useOutgoingRequestState: () => ({ state: "unknown", setState: mockSetState }),
}));
jest.mock("../../analytics", () => ({ analytics: { log: jest.fn() } }));
const mockSetState = jest.fn();
const mockConfirm = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
});

it("keeps a private request pending until the server confirms cancellation", async () => {
  jest.mocked(mockGetFriendStatus).mockResolvedValue("none");
  jest.mocked(addFriend).mockResolvedValue({ pending: true });
  jest.mocked(removeFriend).mockResolvedValue(undefined);
  const screen = await render(<SearchRelationship id={7} privateAccount />);
  await waitFor(() =>
    expect(screen.getByText("Send or check request")).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button"));
  await waitFor(() => expect(screen.getByText("Requested")).toBeTruthy());
  expect(mockSetState).toHaveBeenCalledWith("pending");
  await fireEvent.press(screen.getByRole("button"));
  await waitFor(() => expect(mockSetState).toHaveBeenCalledWith("none"));
  expect(removeFriend).toHaveBeenCalledWith(7);
});

it("offers retry without a follow action when the relationship read fails", async () => {
  jest.mocked(mockGetFriendStatus).mockRejectedValue(new Error("offline"));
  const screen = await render(
    <SearchRelationship id={8} privateAccount={false} />,
  );
  await waitFor(() => expect(screen.getByText("Retry status")).toBeTruthy());
  expect(addFriend).not.toHaveBeenCalled();
});
