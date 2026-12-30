import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import AccountScreen from "../../features/account/AccountScreen";
import type { AccountProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
const mockSignOut = jest.fn<() => Promise<void>>();
const mockRefresh = jest.fn();
const mockPrivacy = jest.fn<(id: number, value: boolean) => Promise<unknown>>();
const mockUser = {
  uid: "uid",
  email: "me@example.com",
  providerData: [{ providerId: "password" }],
};
const mockReauth = jest.fn<() => Promise<void>>();
const mockPassword = jest.fn<() => Promise<void>>();
const mockEmail = jest.fn<() => Promise<void>>();
const mockSync = jest.fn<() => Promise<void>>();
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: jest.fn(),
    replace: jest.fn(),
  }),
}));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({
    profile: {
      status: "loaded",
      uid: "uid",
      profile: { id: 1, user_name: "alex", private: false },
    },
    user: mockUser,
    refreshProfile: mockRefresh,
    retryProfile: jest.fn(),
  }),
}));
jest.mock("../../auth/firebase", () => ({
  getAuthInstance: () => ({ currentUser: mockUser }),
}));
jest.mock("../../auth/providersClient", () => ({
  providerSignInFlow: { signOut: () => mockSignOut() },
}));
jest.mock("../../features/account/api", () => ({
  updateAccountPrivacy: (id: number, value: boolean) => mockPrivacy(id, value),
  syncAccountEmail: () => mockSync(),
}));
jest.mock("../../features/account/DeleteAccountButton", () => () => null);
jest.mock("firebase/auth", () => ({
  EmailAuthProvider: { credential: jest.fn() },
  reauthenticateWithCredential: () => mockReauth(),
  updatePassword: () => mockPassword(),
  updateEmail: () => mockEmail(),
}));
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: (p: { visible: boolean; children: React.ReactNode }) =>
    p.visible ? p.children : null,
}));
const props = {} as AccountProps;
beforeEach(() => {
  jest.clearAllMocks();
  mockPrivacy.mockReset().mockResolvedValue({});
  mockReauth.mockReset().mockResolvedValue(undefined);
  mockPassword.mockReset().mockResolvedValue(undefined);
  mockEmail.mockReset().mockResolvedValue(undefined);
  mockSync.mockReset().mockResolvedValue(undefined);
  mockSignOut.mockReset().mockResolvedValue(undefined);
});

it("opens the shared editor and confirms sign out and deletion", async () => {
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Open edit profile"));
  expect(mockNavigate).toHaveBeenCalledWith("EditProfile");
  await fireEvent.press(screen.getByLabelText("Sign out of account"));
  expect(mockSignOut).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Cancel sign out"));
  await fireEvent.press(screen.getByLabelText("Delete account"));
  expect(screen.getByText("Delete your account?")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Cancel account deletion"));
  expect(screen.queryByText("Delete your account?")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Sign out of account"));
  await fireEvent.press(screen.getByLabelText("Confirm sign out"));
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it("confirms privacy before writing, retains server state on failure and retries", async () => {
  mockPrivacy.mockRejectedValueOnce(new Error("offline"));
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent(
    screen.getByLabelText("Private account"),
    "valueChange",
    true,
  );
  expect(mockPrivacy).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Confirm privacy change"));
  expect(
    await screen.findByText("Could not update privacy. Try again."),
  ).toBeTruthy();
  expect(screen.getByLabelText("Private account").props.value).toBe(false);
  expect(mockRefresh).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Confirm privacy change"));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(mockPrivacy).toHaveBeenCalledWith(1, true);
  expect(screen.getByLabelText("Private account").props.value).toBe(true);
  await fireEvent(
    screen.getByLabelText("Private account"),
    "valueChange",
    false,
  );
  expect(screen.getByText(/Pending requests will remain pending/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Cancel privacy change"));
  expect(mockPrivacy).toHaveBeenCalledTimes(2);
});

it("reauthenticates before changing a password and rejects mismatches", async () => {
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Update password"));
  await fireEvent.changeText(screen.getByLabelText("Current password"), "old");
  await fireEvent.changeText(
    screen.getByLabelText("New password"),
    "new-password",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Confirm password"),
    "mismatch",
  );
  await fireEvent.press(screen.getByLabelText("Save password"));
  expect(screen.getByText("Passwords do not match.")).toBeTruthy();
  expect(mockPassword).not.toHaveBeenCalled();
  await fireEvent.changeText(
    screen.getByLabelText("Confirm password"),
    "new-password",
  );
  await fireEvent.press(screen.getByLabelText("Save password"));
  await waitFor(() => expect(mockPassword).toHaveBeenCalledTimes(1));
  expect(mockReauth).toHaveBeenCalledTimes(1);
});

it("retries email synchronization without changing Firebase email twice", async () => {
  mockSync.mockRejectedValueOnce(new Error("offline"));
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Update email address"));
  await fireEvent.changeText(
    screen.getByLabelText("New email"),
    "new@example.com",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Current password"),
    "password",
  );
  await fireEvent.press(screen.getByLabelText("Save email"));
  expect(await screen.findByText(/profile could not be synced/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Save email"));
  await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(2));
  expect(mockEmail).toHaveBeenCalledTimes(1);
});
