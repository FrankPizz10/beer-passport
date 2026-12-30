import { beforeEach, expect, it, jest } from "@jest/globals";
import {
  needsEmailSync,
  syncCurrentAccountEmail,
} from "../../features/account/emailSync";
import type { ProfileState } from "../../auth/profile";

let mockCurrent: { uid: string; email: string } | null;
const mockSync = jest.fn<(uid: string, email: string) => Promise<void>>();
jest.mock("../../auth/firebase", () => ({
  getAuthInstance: () => ({ currentUser: mockCurrent }),
}));
jest.mock("../../features/account/api", () => ({
  syncAccountEmail: (uid: string, email: string) => mockSync(uid, email),
}));

beforeEach(() => {
  mockCurrent = { uid: "one", email: "one@example.com" };
  mockSync.mockReset().mockResolvedValue(undefined);
});

it("rejects a changed UID or email before sending", async () => {
  await expect(
    syncCurrentAccountEmail({ uid: "two", email: "one@example.com" }),
  ).rejects.toThrow();
  await expect(
    syncCurrentAccountEmail({ uid: "one", email: "other@example.com" }),
  ).rejects.toThrow();
  expect(mockSync).not.toHaveBeenCalled();
});

it("does not report success if the account switches during synchronization", async () => {
  mockSync.mockImplementation(async () => {
    mockCurrent = { uid: "two", email: "two@example.com" };
  });
  await expect(
    syncCurrentAccountEmail({ uid: "one", email: "one@example.com" }),
  ).rejects.toThrow("Sign-in changed");
  expect(mockSync).toHaveBeenCalledWith("one", "one@example.com");
});

it("detects restart recovery from the matching self-profile and permits retry when offline", () => {
  const profile: ProfileState = {
    status: "loaded",
    uid: "one",
    profile: {
      id: 1,
      uid: "one",
      email: "old@example.com",
      user_name: "one",
      private: false,
    },
  };
  expect(needsEmailSync("one", "one@example.com", profile)).toBe(true);
  expect(needsEmailSync("two", "two@example.com", profile)).toBe(false);
  expect(
    needsEmailSync("one", "one@example.com", {
      status: "error",
      uid: "one",
      message: "offline",
    }),
  ).toBe(true);
  expect(needsEmailSync("one", "old@example.com", profile)).toBe(false);
  expect(
    needsEmailSync("two", "two@example.com", {
      status: "error",
      uid: "one",
      message: "offline",
    }),
  ).toBe(false);
});
