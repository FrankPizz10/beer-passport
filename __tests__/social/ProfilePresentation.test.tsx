import React from "react";
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import { UserRow } from "../../features/social/SocialPrimitives";
import { ProfileStats } from "../../features/social/ProfileStats";
import { ThemeProvider } from "../../theme/ThemeProvider";
import {
  canViewProfileSections,
  resolveFriendRelation,
} from "../../features/social/relationship";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

it("opens the selected real user and displays the username", async () => {
  const open = jest.fn();
  const screen = await render(
    <ThemeProvider appearance="dark">
      <UserRow
        user={{ id: 7, user_name: "alex", private: true }}
        onPress={open}
      />
    </ThemeProvider>,
  );
  expect(screen.getByText("@alex")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Open alex's profile" }),
  );
  expect(open).toHaveBeenCalledTimes(1);
});

it("keeps failed counts unknown and private pending profiles inaccessible", async () => {
  const screen = await render(<ProfileStats tried={3} />);
  expect(screen.getAllByText("—")).toHaveLength(2);
  expect(
    canViewProfileSections(resolveFriendRelation(false, true, "pending")),
  ).toBe(false);
  expect(
    canViewProfileSections(resolveFriendRelation(false, true, "unknown")),
  ).toBe(false);
});
