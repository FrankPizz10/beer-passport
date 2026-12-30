import React from "react";
import { expect, it } from "@jest/globals";
import { render } from "@testing-library/react-native";
import { AccountArtwork } from "../../features/account/AccountArtwork";
import { ThemeProvider } from "../../theme/ThemeProvider";

it.each(["light", "dark"] as const)(
  "selects approved %s account art",
  async (appearance) => {
    const screen = await render(
      <ThemeProvider appearance={appearance}>
        <AccountArtwork name="edit" />
      </ThemeProvider>,
    );
    const expected =
      appearance === "light"
        ? require("../../assets/heritage/account/AC-01-pencil-day.png")
        : require("../../assets/heritage/account/AC-01-pencil-night.png");
    expect(
      screen.getByTestId("account-artwork-edit", {
        includeHiddenElements: true,
      }).props.source,
    ).toEqual(expected);
  },
);
