import { beforeEach, expect, it, jest } from "@jest/globals";
import {
  updateAccountPrivacy,
  syncAccountEmail,
} from "../../features/account/api";

const mockPut = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockPatch = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock("../../api", () => ({
  api: {
    put: (...args: unknown[]) => mockPut(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));
beforeEach(() => {
  jest.clearAllMocks();
});

it("uses the caller-scoped privacy route and rejects unconfirmed changes", async () => {
  mockPut.mockResolvedValueOnce({ id: 7, user_name: "alex", private: true });
  await expect(updateAccountPrivacy(7, true)).resolves.toMatchObject({
    private: true,
  });
  expect(mockPut).toHaveBeenCalledWith(
    "/api/users/me/privacy",
    expect.objectContaining({ body: { private: true } }),
  );
  mockPut.mockResolvedValueOnce({ id: 8, user_name: "other", private: false });
  await expect(updateAccountPrivacy(7, false)).rejects.toThrow(
    "could not be verified",
  );
});
it("rejects email synchronization for another identity", async () => {
  mockPatch.mockResolvedValueOnce({ uid: "other", email: "new@example.com" });
  await expect(syncAccountEmail("uid", "new@example.com")).rejects.toThrow(
    "could not be verified",
  );
  expect(mockPatch).toHaveBeenCalledWith(
    "/api/users/email",
    expect.objectContaining({ body: { email: "new@example.com" } }),
  );
});
