/**
 * Theme contract tests (P0.10 + approved Heritage palette).
 *
 * These pin the design system's safety properties:
 * - HERITAGE: semantic roles resolve to the approved Day/Night
 *   values in the design packet.
 * - COMPLETENESS: the dark theme defines every role the light
 *   theme defines, so mode selection can never hit a missing role.
 */
import { describe, expect, it } from "@jest/globals";
import { palette } from "../../theme/palette";
import { darkTheme, lightTheme } from "../../theme/theme";

describe("Heritage Day semantic colors", () => {
  it("maps roles to the approved Day values", () => {
    expect(lightTheme.colors.background).toBe(palette.heritageDayCanvas);
    expect(lightTheme.colors.surface).toBe(palette.heritageDaySurface);
    expect(lightTheme.colors.surfaceMuted).toBe(palette.heritageDaySurface);
    expect(lightTheme.colors.highlight).toBe(palette.heritageDayHeader);
    expect(lightTheme.colors.highlightText).toBe(palette.heritageDayHeaderText);
    expect(lightTheme.colors.title).toBe(palette.heritageDayInk);
    expect(lightTheme.colors.brandInk).toBe(palette.heritageDayInk);
    expect(lightTheme.colors.textPrimary).toBe(palette.heritageDayText);
    expect(lightTheme.colors.textSecondary).toBe(
      palette.heritageDayTextSecondary,
    );
    expect(lightTheme.colors.accentEarned).toBe(palette.heritageDayEarned);
    expect(lightTheme.colors.accentEarnedText).toBe(palette.heritageDayInk);
    expect(lightTheme.colors.danger).toBe(palette.heritageDayError);
    expect(lightTheme.colors.success).toBe(palette.heritageDaySuccess);
    expect(lightTheme.colors.successText).toBe(palette.heritageDayCanvas);
    expect(lightTheme.colors.border).toBe(palette.heritageDayBoundary);
    expect(lightTheme.colors.overlay).toBe(palette.overlayBlack);
  });
});

describe("Heritage Night semantic colors", () => {
  it("defines exactly the same semantic roles as the light theme", () => {
    expect(Object.keys(darkTheme.colors).sort()).toEqual(
      Object.keys(lightTheme.colors).sort(),
    );
  });

  it("maps roles to the approved Night values", () => {
    expect(darkTheme.colors.background).toBe(palette.heritageNightCanvas);
    expect(darkTheme.colors.surface).toBe(palette.heritageNightSurface);
    expect(darkTheme.colors.surfaceMuted).toBe(palette.heritageNightSurface);
    expect(darkTheme.colors.highlight).toBe(palette.heritageNightHeader);
    expect(darkTheme.colors.highlightText).toBe(
      palette.heritageNightHeaderText,
    );
    expect(darkTheme.colors.title).toBe(palette.heritageNightText);
    expect(darkTheme.colors.brandInk).toBe(palette.heritageNightInk);
    expect(darkTheme.colors.textPrimary).toBe(palette.heritageNightText);
    expect(darkTheme.colors.textSecondary).toBe(
      palette.heritageNightTextSecondary,
    );
    expect(darkTheme.colors.accentEarned).toBe(palette.heritageNightEarned);
    expect(darkTheme.colors.accentEarnedText).toBe(palette.heritageNightInk);
    expect(darkTheme.colors.danger).toBe(palette.heritageNightError);
    expect(darkTheme.colors.success).toBe(palette.heritageNightSuccess);
    expect(darkTheme.colors.successText).toBe(palette.heritageNightCanvas);
    expect(darkTheme.colors.border).toBe(palette.heritageNightBoundary);
    expect(darkTheme.colors.overlay).toBe(palette.overlayBlack);
    expect(darkTheme.mode).toBe("dark");
    expect(lightTheme.mode).toBe("light");
    expect(darkTheme.colors.background).not.toBe(lightTheme.colors.background);
  });

  it("shares the appearance-independent scales with the light theme", () => {
    expect(darkTheme.spacing).toBe(lightTheme.spacing);
    expect(darkTheme.fontSizes).toBe(lightTheme.fontSizes);
    expect(darkTheme.radii).toBe(lightTheme.radii);
    expect(darkTheme.elevation).toBe(lightTheme.elevation);
  });
});

describe("token scales hold the app's existing values", () => {
  it("spacing is anchored on the dominant value 10", () => {
    expect(lightTheme.spacing.md).toBe(10);
    expect(lightTheme.spacing.xs).toBe(5);
    expect(lightTheme.spacing.xxxxl).toBe(32);
  });

  it("elevation presets reproduce the two existing shadow treatments", () => {
    // Legacy basicCard shadow (theme/styles.ts).
    expect(lightTheme.elevation.card.shadowOpacity).toBe(0.5);
    expect(lightTheme.elevation.card.shadowRadius).toBe(5);
    expect(lightTheme.elevation.card.shadowOffset).toEqual({
      width: 1,
      height: 1,
    });
    // Version-gate banner shadow.
    expect(lightTheme.elevation.raised.shadowOpacity).toBe(0.2);
    expect(lightTheme.elevation.raised.shadowRadius).toBe(4);
    expect(lightTheme.elevation.raised.elevation).toBe(4);
  });

  it("sizing carries the 48pt touch-target contract", () => {
    expect(lightTheme.sizing.minTouchTarget).toBe(48);
    expect(lightTheme.sizing.buttonMinWidth).toBe(200);
  });
});
