import { describe, expect, it } from "@jest/globals";
import { darkTheme, lightTheme } from "../../theme/theme";
import { palette } from "../../theme/palette";

function luminance(hex: string): number {
  const channels = hex.match(/[\da-f]{2}/gi);
  if (!channels || channels.length !== 3) throw new Error("Expected RGB hex");
  const linear = channels.map((channel) => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (values[1]! + 0.05) / (values[0]! + 0.05);
}

describe("Heritage contrast", () => {
  it("records the reported pairs and their intended limits", () => {
    expect(
      contrast(palette.heritageNightHeader, palette.heritageNightCanvas),
    ).toBeCloseTo(1.31, 2);
    expect(
      contrast(palette.heritageDayGoldLine, palette.heritageDayCanvas),
    ).toBeCloseTo(4.18, 2);
  });

  it.each([lightTheme, darkTheme])(
    "$mode pairs text and action boundaries",
    ({ colors }) => {
      for (const surface of [colors.background, colors.surface]) {
        expect(contrast(colors.accentText, surface)).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(contrast(colors.actionBorder, surface)).toBeGreaterThanOrEqual(
          3,
        );
      }
      expect(
        contrast(colors.primaryText, colors.primary),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(colors.highlightText, colors.highlight),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(colors.triedActionText, colors.triedActionFill),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(colors.likedActionText, colors.likedActionFill),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(colors.accentEarnedLine, colors.background),
      ).toBeGreaterThanOrEqual(3);
    },
  );
});
