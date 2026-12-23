import { describe, expect, it } from "@jest/globals";
import { StyleSheet } from "react-native";
import { responsiveControlRowStyle } from "../../components/ResponsiveControlRow";

describe("ResponsiveControlRow", () => {
  it("keeps controls beside their copy at standard text size", () => {
    expect(StyleSheet.flatten(responsiveControlRowStyle(1, 390))).toMatchObject(
      {
        flexDirection: "row",
        alignItems: "center",
      },
    );
  });

  it("stacks account controls at 200% on compact widths", () => {
    expect(StyleSheet.flatten(responsiveControlRowStyle(2, 390))).toMatchObject(
      {
        flexDirection: "column",
        alignItems: "stretch",
        justifyContent: "center",
      },
    );
  });

  it("stacks earlier on compact screens as text starts enlarging", () => {
    expect(
      StyleSheet.flatten(responsiveControlRowStyle(1.3, 390)),
    ).toMatchObject({
      flexDirection: "column",
      alignItems: "stretch",
      justifyContent: "center",
    });
  });

  it("keeps wider screens in a row until larger text needs stacking", () => {
    expect(
      StyleSheet.flatten(responsiveControlRowStyle(1.3, 430)),
    ).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
  });
});
