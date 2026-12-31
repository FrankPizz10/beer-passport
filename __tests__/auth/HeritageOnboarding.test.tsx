import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import CompleteProfile from "../../features/auth/CompleteProfile";
import { PasswordRecovery } from "../../features/auth/PasswordRecovery";
import { validateProfileFields } from "../../features/auth/onboardingValidation";
import type { CompleteProfileProps } from "../../app/navigationTypes";

const mockProvision =
  jest.fn<() => Promise<{ status: string; message?: string }>>();
const mockReset = jest.fn<() => Promise<void>>();
const mockCheck = jest.fn<() => Promise<{ exists: boolean; type: string }>>();
const mockRefresh = jest.fn();
const mockReplace = jest.fn();
const mockClear = jest.fn();
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ replace: mockReplace }),
}));
jest.mock("../../auth/AuthContext", () => ({
  __esModule: true,
  default: jest.requireActual<typeof React>("react").createContext({
    user: { uid: "uid", email: "me@example.com" },
    refreshProfile: () => mockRefresh(),
  }),
  checkUserExists: () => mockCheck(),
}));
jest.mock("../../auth/firebase", () => ({ getAuthInstance: () => ({}) }));
jest.mock("../../auth/providersClient", () => ({
  providerSignInFlow: {
    getPendingProvisioning: () => null,
    clearPendingProvisioning: () => mockClear(),
    signOut: async () => undefined,
  },
}));
jest.mock("../../auth/provisioningClient", () => ({
  provisionProfileWithApi: () => mockProvision(),
}));
jest.mock("firebase/auth", () => ({
  sendPasswordResetEmail: () => mockReset(),
}));
jest.mock("../../analytics", () => ({ analytics: { log: jest.fn() } }));
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: (p: { visible: boolean; children: React.ReactNode }) =>
    p.visible ? p.children : null,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCheck.mockReset().mockResolvedValue({ exists: false, type: "username" });
  mockProvision
    .mockReset()
    .mockResolvedValue({ status: "failed", message: "Try again later." });
  mockReset.mockReset().mockResolvedValue(undefined);
});

it("validates age and username before provisioning", async () => {
  expect(validateProfileFields("alex", "21")).toBe("");
  expect(validateProfileFields("alex", "21x")).toMatch(/21/);
  expect(validateProfileFields("a".repeat(17), "30")).toMatch(/16/);
  const screen = await render(
    <CompleteProfile {...({} as CompleteProfileProps)} />,
  );
  await fireEvent.press(screen.getByLabelText("Complete profile"));
  expect(screen.getByText("You must be at least 21 years old.")).toBeTruthy();
  expect(mockProvision).not.toHaveBeenCalled();
});

it("keeps the identity and entered fields after provisioning failure, then retries", async () => {
  const screen = await render(
    <CompleteProfile {...({} as CompleteProfileProps)} />,
  );
  await fireEvent.changeText(screen.getByLabelText("Username"), "alex");
  await fireEvent.changeText(screen.getByLabelText("Age"), "30");
  await fireEvent.press(screen.getByLabelText("Complete profile"));
  expect(await screen.findByText("Try again later.")).toBeTruthy();
  expect(screen.getByLabelText("Username").props.value).toBe("alex");
  expect(mockReplace).not.toHaveBeenCalled();
  expect(mockRefresh).not.toHaveBeenCalled();
  mockProvision.mockResolvedValueOnce({ status: "alreadyExisted" });
  await fireEvent.press(screen.getByLabelText("Complete profile"));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(mockReplace).toHaveBeenCalledWith("BottomTabNavigator");
});

it("shows a recoverable reset error and treats unknown accounts identically", async () => {
  mockReset
    .mockRejectedValueOnce(new Error("offline"))
    .mockRejectedValueOnce({ code: "auth/user-not-found" });
  const screen = await render(
    <PasswordRecovery
      initialEmail="me@example.com"
      onClose={() => undefined}
    />,
  );
  await fireEvent.press(screen.getByLabelText("Send password reset email"));
  expect(await screen.findByText(/Check your connection/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Send password reset email"));
  expect(await screen.findByText(/If an account uses that email/)).toBeTruthy();
  expect(mockReset).toHaveBeenCalledTimes(2);
});
