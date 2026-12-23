import { describe, expect, it, jest } from "@jest/globals";
import { render } from "@testing-library/react-native";
import React from "react";
import { ContextualBackButton } from "../../components/ContextualBackButton";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

describe("ContextualBackButton", () => {
  it("caps navigation chrome while retaining its accessible button label", async () => {
    const rendered = await render(
      <ContextualBackButton label="Back to Discover" onPress={jest.fn()} />,
    );

    expect(
      rendered.getByRole("button", { name: "Back to Discover" }),
    ).toBeTruthy();
    expect(
      rendered.getByText("Back to Discover").props.maxFontSizeMultiplier,
    ).toBe(1.3);
  });
});
