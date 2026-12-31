import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import EditProfileScreen from "../../features/account/EditProfileScreen";
import type { EditProfileProps } from "../../app/navigationTypes";

jest.mock("../../auth/firebase", () => ({ getAuthInstance: () => null }));
jest.mock("../../features/account/api", () => ({
  updateAccountPrivacy: jest.fn(),
}));

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const mockBack = jest.fn();
const mockRetry = jest.fn();
let mockProfile: { status: string; profile?: { user_name: string } };
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ goBack: mockBack }),
}));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({ profile: mockProfile, retryProfile: mockRetry }),
}));
function props(source: string) {
  return {
    route: { key: "editor" },
    navigation: {
      getState: () => ({
        routes: [
          { key: "source", name: source },
          { key: "editor", name: "EditProfile" },
        ],
      }),
    },
  } as unknown as EditProfileProps;
}
beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = { status: "loaded", profile: { user_name: "alex" } };
});

it.each([
  ["Account", "Back to account settings"],
  ["Profile", "Back to profile"],
])(
  "returns to %s and never offers an unsupported username write",
  async (source, label) => {
    const screen = await render(<EditProfileScreen {...props(source)} />);
    expect(screen.getByText("@alex")).toBeTruthy();
    expect(
      screen.getByText("Username changes are currently unavailable."),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Update username")).toBeNull();
    expect(screen.queryByDisplayValue("alex")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: label }));
    expect(mockBack).toHaveBeenCalledTimes(1);
  },
);

it("retries a failed profile read without offering a save or showing success", async () => {
  mockProfile = { status: "error" };
  const screen = await render(<EditProfileScreen {...props("Account")} />);
  expect(screen.queryByText("@alex")).toBeNull();
  expect(screen.queryByText(/updated|saved/i)).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry loading your profile" }),
  );
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText("Update username")).toBeNull();
});
