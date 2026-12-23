import { describe, expect, it } from "@jest/globals";
import { StyleSheet } from "react-native";
import { responsiveControlRowStyle } from "../../components/ResponsiveControlRow";

describe("ResponsiveControlRow", () => {
  it("keeps controls beside their copy at standard text size", () => {
    expect(StyleSheet.flatten(responsiveControlRowStyle(1))).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
  });

  it("stacks controls when accessibility text needs more width", () => {
    expect(StyleSheet.flatten(responsiveControlRowStyle(3))).toMatchObject({
      flexDirection: "column",
      alignItems: "stretch",
      justifyContent: "center",
    });
  });
});
