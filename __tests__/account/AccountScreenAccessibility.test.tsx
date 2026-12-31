import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import AccountScreen from "../../features/account/AccountScreen";
import type { AccountProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
const mockSignOut = jest.fn<() => Promise<void>>();
const mockRefresh = jest.fn();
const mockPrivacy = jest.fn<(id: number, value: boolean) => Promise<unknown>>();
let mockUser = {
  uid: "uid",
  email: "me@example.com",
  providerData: [{ providerId: "password" }],
};
const mockReauth = jest.fn<() => Promise<void>>();
const mockPassword = jest.fn<() => Promise<void>>();
const mockStageRead = jest.fn<() => Promise<string | null>>();
const mockDeleteBackend = jest.fn<(uid: string) => Promise<{ uid: string }>>();
const mockDeleteIdentity = jest.fn<(uid: string) => Promise<void>>();
const mockEmail =
  jest.fn<(user: typeof mockUser, email: string) => Promise<void>>();
const mockSync = jest.fn<(uid: string, email: string) => Promise<void>>();
let mockProfileEmail = "me@example.com";
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: jest.fn(),
    replace: jest.fn(),
  }),
}));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({
    session: { status: "signedIn", uid: mockUser.uid },
    profile: {
      status: "loaded",
      uid: mockUser.uid,
      profile: {
        id: 1,
        uid: mockUser.uid,
        email: mockProfileEmail,
        user_name: "alex",
        private: false,
      },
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
  syncAccountEmail: (uid: string, email: string) => mockSync(uid, email),
}));
jest.mock("../../auth/deletionClient", () => {
  const { AccountDeletionFlow } = jest.requireActual<
    typeof import("../../auth/deletion")
  >("../../auth/deletion");
  return {
    createAccountDeletionFlow: () =>
      new AccountDeletionFlow({
        getCurrentUid: () => mockUser.uid,
        deleteBackendAccount: mockDeleteBackend,
        deleteFirebaseUser: mockDeleteIdentity,
        reauthenticateWithPassword: mockReauth,
        hasPasswordProvider: () => true,
        stageStore: {
          getBackendDeletedUid: mockStageRead,
          setBackendDeletedUid: async () => {},
          clear: async () => {},
        },
      }),
  };
});
jest.mock("firebase/auth", () => ({
  EmailAuthProvider: { credential: jest.fn() },
  reauthenticateWithCredential: () => mockReauth(),
  updatePassword: () => mockPassword(),
  updateEmail: (user: typeof mockUser, email: string) => mockEmail(user, email),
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
  mockUser = {
    uid: "uid",
    email: "me@example.com",
    providerData: [{ providerId: "password" }],
  };
  mockProfileEmail = "me@example.com";
  mockEmail.mockReset().mockImplementation(async (user, email) => {
    user.email = email;
  });
  mockSync.mockReset().mockResolvedValue(undefined);
  mockSignOut.mockReset().mockResolvedValue(undefined);
  mockStageRead.mockReset().mockResolvedValue(null);
  mockDeleteBackend.mockReset().mockImplementation(async (uid) => ({ uid }));
  mockDeleteIdentity.mockReset().mockResolvedValue(undefined);
});

it("locks cancellation while the deletion stage is being read", async () => {
  let finishStage!: (uid: string | null) => void;
  mockStageRead.mockReturnValue(
    new Promise((resolve) => {
      finishStage = resolve;
    }),
  );
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Delete account"));
  await fireEvent.press(screen.getByLabelText("Confirm account deletion"));
  expect(mockStageRead).toHaveBeenCalledTimes(1);
  expect(mockDeleteBackend).not.toHaveBeenCalled();
  expect(
    screen.getByLabelText("Cancel account deletion").props.accessibilityState
      .disabled,
  ).toBe(true);
  await fireEvent.press(screen.getByLabelText("Cancel account deletion"));
  expect(screen.getByText("Delete your account?")).toBeTruthy();
  await act(async () => {
    finishStage(null);
  });
  await waitFor(() => expect(mockDeleteBackend).toHaveBeenCalledWith("uid"));
  expect(mockDeleteIdentity).toHaveBeenCalledWith("uid");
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
  expect(
    screen.getByLabelText("Private account", { includeHiddenElements: true })
      .props.value,
  ).toBe(false);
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

it("keeps sign out failure visible in the dialog and allows retry", async () => {
  mockSignOut.mockRejectedValueOnce(new Error("offline"));
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Sign out of account"));
  await fireEvent.press(screen.getByLabelText("Confirm sign out"));
  expect(screen.getByText("Could not sign out. Try again.")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Confirm sign out"));
  expect(mockSignOut).toHaveBeenCalledTimes(2);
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

it("changes Firebase email once and confirms backend synchronization before closing", async () => {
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
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(mockSync).toHaveBeenCalledWith("uid", "new@example.com");
  expect(mockEmail).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText("Save email")).toBeNull();
});

it("allows closing after failure and retries without another Firebase change", async () => {
  mockSync
    .mockRejectedValueOnce(new Error("offline"))
    .mockRejectedValueOnce(new Error("server"));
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
  expect(mockRefresh).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Retry email sync"));
  expect(await screen.findByText(/profile could not be synced/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Close email update"));
  expect(screen.queryByLabelText("Retry email sync")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Sync sign-in email"));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(mockSync).toHaveBeenCalledTimes(3);
  expect(mockEmail).toHaveBeenCalledTimes(1);
  expect(mockReauth).toHaveBeenCalledTimes(1);
});

it("recovers after restart from the server profile mismatch without stored credentials", async () => {
  mockUser.email = "new@example.com";
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Sync sign-in email"));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(mockSync).toHaveBeenCalledWith("uid", "new@example.com");
  expect(mockEmail).not.toHaveBeenCalled();
  expect(mockReauth).not.toHaveBeenCalled();
});

it("does not carry pending recovery to another signed-in account", async () => {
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
  await screen.findByText(/profile could not be synced/);
  await fireEvent.press(screen.getByLabelText("Close email update"));
  mockUser = { ...mockUser, uid: "other", email: "other@example.com" };
  mockProfileEmail = "other@example.com";
  await screen.rerender(<AccountScreen {...props} />);
  expect(screen.queryByLabelText("Sync sign-in email")).toBeNull();
  expect(mockSync).toHaveBeenCalledTimes(1);
});

it("keeps persistent failures retryable without false success or trapping the user", async () => {
  mockUser.email = "new@example.com";
  mockSync.mockRejectedValue(new Error("offline"));
  const screen = await render(<AccountScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("Sync sign-in email"));
  expect(
    await screen.findByText(/Could not sync your sign-in email/),
  ).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Sync sign-in email"));
  expect(
    await screen.findByText(/Could not sync your sign-in email/),
  ).toBeTruthy();
  expect(mockRefresh).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Open edit profile"));
  expect(mockNavigate).toHaveBeenCalledWith("EditProfile");
});

it("does not change or sync email after switching accounts during reauthentication", async () => {
  mockReauth.mockImplementation(async () => {
    mockUser = { ...mockUser, uid: "other", email: "other@example.com" };
  });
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
  expect(await screen.findByText(/Could not update your account/)).toBeTruthy();
  expect(mockEmail).not.toHaveBeenCalled();
  expect(mockSync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Close email update"));
});
