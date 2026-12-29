import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  cleanup,
  fireEvent,
  render,
  userEvent,
  within,
} from "@testing-library/react-native";
import React from "react";
import { StyleSheet, type Modal } from "react-native";
import AccountScreen from "../../features/account/AccountScreen";
import type { AccountProps } from "../../app/navigationTypes";
import { ThemeProvider } from "../../theme/ThemeProvider";

let mockShowUsername = false;
jest.mock("react-native/Libraries/Modal/Modal", () => {
  return {
    __esModule: true,
    default: (props: React.ComponentProps<typeof Modal>) =>
      props.visible || (mockShowUsername && props.id === "UsernameModal")
        ? props.children
        : null,
  };
});

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ goBack: jest.fn(), replace: jest.fn() }),
}));
jest.mock("firebase/auth", () => ({
  EmailAuthProvider: { credential: jest.fn() },
  reauthenticateWithCredential: jest.fn(),
  updateEmail: jest.fn(),
  updatePassword: jest.fn(),
}));
jest.mock("../../auth/firebase", () => ({
  auth: { currentUser: { email: "test@example.com" } },
}));
jest.mock("../../auth/AuthContext", () => ({ checkUserExists: jest.fn() }));
jest.mock("../../auth/providersClient", () => ({
  providerSignInFlow: { signOut: jest.fn(async () => undefined) },
}));
jest.mock("../../api/legacyRequests", () => ({ updateEmailInDB: jest.fn() }));
jest.mock("../../features/auth/CreateNewAccount", () => ({
  ProfanityMatcher: { hasMatch: () => false },
}));
jest.mock("../../features/account/DeleteAccountButton", () => () => null);

afterEach(() => {
  mockShowUsername = false;
  cleanup();
});

const props = {
  navigation: { goBack: jest.fn(), replace: jest.fn() },
  route: { key: "Account-1", name: "Account", params: undefined },
} as unknown as AccountProps;

describe("AccountScreen accessibility scaling", () => {
  it("keeps password fields, validation and dismissal in one keyboard-aware scroll surface", async () => {
    const screen = await render(
      <ThemeProvider appearance="light">
        <AccountScreen {...props} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByLabelText("Update password"));
    const keyboard = screen.getByTestId("password-dialog-keyboard");
    expect(StyleSheet.flatten(keyboard.props.style)).toMatchObject({ flex: 1 });
    const scroll = screen.getByTestId("password-dialog-scroll");
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    expect(scroll.props.keyboardDismissMode).toBe("none");
    for (const label of ["Old password", "New password", "Confirm password"]) {
      expect(within(scroll).getByLabelText(label).props.secureTextEntry).toBe(
        true,
      );
    }
    const close = within(scroll).getByRole("button", {
      name: "Close password dialog",
    });
    expect(StyleSheet.flatten(close.props.style)).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
    await fireEvent.press(
      within(scroll).getByRole("button", { name: "Update password" }),
    );
    expect(
      within(scroll).getByText("Please enter your current password"),
    ).toBeOnTheScreen();
    await fireEvent.changeText(
      within(scroll).getByLabelText("Old password"),
      "old",
    );
    await fireEvent.changeText(
      within(scroll).getByLabelText("New password"),
      "new",
    );
    await fireEvent.changeText(
      within(scroll).getByLabelText("Confirm password"),
      "different",
    );
    await fireEvent.press(
      within(scroll).getByRole("button", { name: "Update password" }),
    );
    expect(
      within(scroll).getByText("Passwords do not match"),
    ).toBeOnTheScreen();
    await fireEvent.press(close);
    expect(screen.queryByTestId("password-dialog-scroll")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Update password"));
    expect(screen.getByLabelText("Old password").props.value).toBe("");
  });
  it("lets account information, headings and shared actions scale to 200%", async () => {
    const screen = await render(
      <ThemeProvider appearance="light">
        <AccountScreen {...props} />
      </ThemeProvider>,
    );

    for (const text of [
      "Account settings",
      "Manage your sign-in details and account access.",
      "Email address",
      "Change the email used to sign in",
    ]) {
      expect(
        screen.getByText(text).props.maxFontSizeMultiplier,
      ).toBeUndefined();
    }

    const updateAction = screen.getByLabelText("Update email address");
    expect(updateAction.props.accessibilityRole).toBe("button");
    expect(
      within(updateAction).getByText("Update").props.maxFontSizeMultiplier,
    ).toBe(2);
  });

  it("keeps email dialog fields and action flexible at 200%", async () => {
    const screen = await render(
      <ThemeProvider appearance="light">
        <AccountScreen {...props} />
      </ThemeProvider>,
    );

    await userEvent
      .setup()
      .press(screen.getByLabelText("Update email address"));

    const scroll = screen.getByTestId("email-dialog-scroll");
    expect(screen.getByTestId("email-dialog-keyboard")).toBeOnTheScreen();
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    expect(scroll.props.keyboardDismissMode).toBe("none");
    expect(
      within(scroll).getByLabelText("Current password").props.secureTextEntry,
    ).toBe(true);
    const close = within(scroll).getByRole("button", {
      name: "Close email dialog",
    });
    expect(StyleSheet.flatten(close.props.style)).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
    await fireEvent.press(
      within(scroll).getByRole("button", { name: "Update email address" }),
    );
    expect(within(scroll).getByText("Please enter an email")).toBeOnTheScreen();
    const newEmail = screen.getByLabelText("New email");
    expect(newEmail.props.maxFontSizeMultiplier).toBe(2);
    expect(newEmail.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: "100%" })]),
    );
    expect(screen.getAllByLabelText("Update email address")).toHaveLength(2);
    expect(screen.getByText("Update Email").props.maxFontSizeMultiplier).toBe(
      2,
    );
    await fireEvent.press(close);
    expect(screen.queryByTestId("email-dialog-scroll")).toBeNull();
  });

  it("keeps the existing username dialog in a keyboard-aware scroll surface", async () => {
    // The settings screen has no username entry point, so expose the existing modal.
    mockShowUsername = true;
    const screen = await render(<AccountScreen {...props} />);
    expect(screen.getByTestId("username-dialog-keyboard")).toBeOnTheScreen();
    const scroll = screen.getByTestId("username-dialog-scroll");
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    expect(scroll.props.keyboardDismissMode).toBe("none");
    expect(within(scroll).getByLabelText("Username")).toBeOnTheScreen();
    expect(
      within(scroll).getByRole("button", { name: "Update username" }),
    ).toBeOnTheScreen();
    const close = within(scroll).getByRole("button", {
      name: "Close username dialog",
    });
    expect(StyleSheet.flatten(close.props.style)).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
  });
});
