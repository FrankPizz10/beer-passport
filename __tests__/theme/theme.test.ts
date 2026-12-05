/**
 * Theme contract tests (P0.10).
 *
 * These pin the design system's safety properties:
 * - PARITY: every light semantic role resolves to exactly the
 *   value the app used before P0.10. Changing a light value must
 *   fail here until it is a deliberate, reviewed design change.
 * - COMPLETENESS: the dark theme defines every role the light
 *   theme defines, so mode selection can never hit a missing role.
 * - PLACEHOLDER STATUS: dark values currently equal the light
 *   values role-for-role. That equality is the documented
 *   placeholder state, not a designed palette; when real dark
 *   values are approved, update these assertions with that change.
 */
import { describe, expect, it } from "@jest/globals";
import {
  BackgroundColor,
  ButtonColor,
  MainButtonColor,
  MainHighlightColor,
  TitleColor,
  TryLikeButtonColor,
} from "../../theme/colors";
import { palette } from "../../theme/palette";
import { darkTheme, lightTheme } from "../../theme/theme";

describe("light theme parity with the pre-P0.10 values", () => {
  it("maps the legacy palette constants onto their roles unchanged", () => {
    expect(lightTheme.colors.primary).toBe(ButtonColor);
    expect(lightTheme.colors.title).toBe(TitleColor);
    expect(lightTheme.colors.background).toBe(BackgroundColor);
    expect(lightTheme.colors.highlight).toBe(MainHighlightColor);
    expect(lightTheme.colors.surfaceMuted).toBe(MainButtonColor);
    expect(lightTheme.colors.accentTryLike).toBe(TryLikeButtonColor);
  });

  it("maps the roles that were named-color literals in screens", () => {
    expect(lightTheme.colors.surface).toBe("white");
    expect(lightTheme.colors.primaryText).toBe("white");
    expect(lightTheme.colors.highlightText).toBe("white");
    expect(lightTheme.colors.textInverse).toBe("white");
    expect(lightTheme.colors.dangerText).toBe("white");
    expect(lightTheme.colors.textPrimary).toBe("black");
    expect(lightTheme.colors.border).toBe("black");
    expect(lightTheme.colors.inputBorder).toBe("black");
    expect(lightTheme.colors.shadow).toBe("black");
    expect(lightTheme.colors.textSecondary).toBe("gray");
    expect(lightTheme.colors.textDisabled).toBe("gray");
    expect(lightTheme.colors.borderMuted).toBe("gray");
    expect(lightTheme.colors.divider).toBe("gray");
    expect(lightTheme.colors.inputPlaceholder).toBe("gray");
    expect(lightTheme.colors.danger).toBe("red");
    expect(lightTheme.colors.accentEarned).toBe("gold");
    expect(lightTheme.colors.surfaceInverse).toBe("#424242");
    expect(lightTheme.colors.overlay).toBe("rgba(0,0,0,0.5)");
  });

  it("sources its values from the primitive palette layer", () => {
    expect(lightTheme.colors.primary).toBe(palette.brandRed);
    expect(lightTheme.colors.highlight).toBe(palette.brandNavy);
    expect(lightTheme.colors.surfaceMuted).toBe(palette.grayBlue);
    expect(lightTheme.colors.surfaceInverse).toBe(palette.darkGray);
    expect(lightTheme.colors.overlay).toBe(palette.overlayBlack);
  });
});

describe("dark theme structure", () => {
  it("defines exactly the same semantic roles as the light theme", () => {
    expect(Object.keys(darkTheme.colors).sort()).toEqual(
      Object.keys(lightTheme.colors).sort(),
    );
  });

  it("currently maps every role to the light value (documented placeholder)", () => {
    for (const role of Object.keys(
      lightTheme.colors,
    ) as (keyof typeof lightTheme.colors)[]) {
      expect(darkTheme.colors[role]).toBe(lightTheme.colors[role]);
    }
    expect(darkTheme.mode).toBe("dark");
    expect(lightTheme.mode).toBe("light");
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
