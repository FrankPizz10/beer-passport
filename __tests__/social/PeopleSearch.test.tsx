import React, { useState } from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PeopleSearch } from "../../features/social/PeopleSearch";
import { fetchAllUsers } from "../../api/legacyRequests";
import { getFriendStatus } from "../../features/social/api";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../api/auth", () => ({ useAuthUid: () => "uid" }));
jest.mock("../../api/legacyRequests", () => ({
  fetchAllUsers: jest.fn(),
  addFriend: jest.fn(),
  removeFriend: jest.fn(),
}));
jest.mock("../../features/social/api", () => ({ getFriendStatus: jest.fn() }));
jest.mock("../../analytics", () => ({ analytics: { log: jest.fn() } }));

const open = jest.fn();
function Search() {
  const [value, setValue] = useState("");
  return (
    <PeopleSearch value={value} onChange={setValue} ownId={1} onOpen={open} />
  );
}
function mount(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <Search />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(fetchAllUsers).mockResolvedValue([
    { id: 1, user_name: "me", private: false },
    { id: 2, user_name: "alex", private: false },
    { id: 3, user_name: "jamie", private: true },
  ]);
  jest.mocked(getFriendStatus).mockResolvedValue("none");
});

it("reads relationships only for matching search results and shares cached reads", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const screen = await mount(client);
  expect(fetchAllUsers).not.toHaveBeenCalled();
  expect(getFriendStatus).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Search usernames"), "alex");
  await waitFor(() => expect(screen.getByText("@alex")).toBeTruthy());
  await waitFor(() => expect(screen.getByText("Follow")).toBeTruthy());
  expect(getFriendStatus).toHaveBeenCalledTimes(1);
  expect(getFriendStatus).toHaveBeenCalledWith(2);
  await fireEvent.press(
    screen.getByRole("button", { name: "Open alex's profile" }),
  );
  expect(open).toHaveBeenCalledWith(2);
  await fireEvent.changeText(screen.getByLabelText("Search usernames"), "");
  await fireEvent.changeText(screen.getByLabelText("Search usernames"), "alex");
  await waitFor(() => expect(screen.getByText("@alex")).toBeTruthy());
  expect(getFriendStatus).toHaveBeenCalledTimes(1);
  client.clear();
});

it("retries failed directory reads without showing fabricated results", async () => {
  jest.mocked(fetchAllUsers).mockRejectedValueOnce(new Error("offline"));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const screen = await mount(client);
  await fireEvent.changeText(
    screen.getByLabelText("Search usernames"),
    "jamie",
  );
  await waitFor(() =>
    expect(screen.getByText("Search unavailable")).toBeTruthy(),
  );
  expect(getFriendStatus).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry user search" }),
  );
  await waitFor(() => expect(screen.getByText("@jamie")).toBeTruthy());
  client.clear();
});
