/**
 * Semantic themes (P0.10): the middle layer of the styling system.
 *
 *   palette (theme/palette.ts, raw values, theme-internal)
 *     → semantic themes (this file: role → palette reference)
 *       → components consume ONLY these roles via useTheme()
 *
 * Roles are named by PURPOSE, never by hue, so a future palette or
 * appearance change touches this mapping only. Every light role
 * below resolves to exactly the value the app has always used for
 * that purpose (sourced from theme/colors.ts and the pre-P0.10
 * screen styles); P0.10 selected no new colors. A parity test
 * (__tests__/theme/theme.test.ts) fails if a light value changes
 * casually.
 *
 * Roles the app does NOT have today are deliberately absent:
 * `success`, `warning`, a distinct `link` role, and an input
 * background fill have no current value anywhere in the app, and
 * inventing one would be a design decision. They arrive with the
 * design work that supplies real values (docs/architecture.md).
 */
import { palette } from "./palette";
import {
  borderWidths,
  elevation,
  fontSizes,
  fontWeights,
  lineHeights,
  motion,
  radii,
  sizing,
  spacing,
} from "./tokens";

/** The appearances the styling architecture can resolve. */
export type AppearanceMode = "light" | "dark";

/**
 * Semantic color roles. Both appearance themes must define EVERY
 * role (the interface is the completeness contract; a test asserts
 * the light and dark key sets are identical).
 */
export interface ThemeColors {
  /** Default screen background. */
  background: string;
  /** Raised surface on the background (sheets, banners). */
  surface: string;
  /** Muted surface (cards, badges, secondary buttons). */
  surfaceMuted: string;
  /** Inverse (dark) surface: connectivity banner, notice bars. */
  surfaceInverse: string;
  /** Primary action color (brand red). */
  primary: string;
  /** Text/icons on `primary`. */
  primaryText: string;
  /** Brand highlight: header bar, in-app primary actions (navy). */
  highlight: string;
  /** Text/icons on `highlight`. */
  highlightText: string;
  /** Heading and title text. */
  title: string;
  /** Default body text. */
  textPrimary: string;
  /** Secondary text: placeholders, captions, muted labels. */
  textSecondary: string;
  /**
   * Disabled text. The app has no distinct disabled color today;
   * this maps to the same muted gray as `textSecondary` and is a
   * separate role so a future design can diverge them in one place.
   */
  textDisabled: string;
  /** Text on colored/inverse surfaces. */
  textInverse: string;
  /** Destructive actions and error emphasis (named red). */
  danger: string;
  /** Text/icons on `danger`. */
  dangerText: string;
  /** Default borders (text inputs, outlines). */
  border: string;
  /** Muted borders. */
  borderMuted: string;
  /** Dividers and hairline separators. */
  divider: string;
  /** Modal scrim. */
  overlay: string;
  /** Text input borders. */
  inputBorder: string;
  /** Text input placeholder text. */
  inputPlaceholder: string;
  /** Try/like action accent (slate blue). */
  accentTryLike: string;
  /** Earned/achievement accent (gold). */
  accentEarned: string;
  /** Shadow color carried by the elevation presets. */
  shadow: string;
}

const lightColors: ThemeColors = {
  background: palette.white,
  surface: palette.white,
  surfaceMuted: palette.grayBlue,
  surfaceInverse: palette.darkGray,
  primary: palette.brandRed,
  primaryText: palette.white,
  highlight: palette.brandNavy,
  highlightText: palette.white,
  title: palette.brandNavy,
  textPrimary: palette.black,
  textSecondary: palette.gray,
  textDisabled: palette.gray,
  textInverse: palette.white,
  danger: palette.red,
  dangerText: palette.white,
  border: palette.black,
  borderMuted: palette.gray,
  divider: palette.gray,
  overlay: palette.overlayBlack,
  inputBorder: palette.black,
  inputPlaceholder: palette.gray,
  accentTryLike: palette.slateBlue,
  accentEarned: palette.gold,
  shadow: palette.black,
};

/**
 * Dark theme — STRUCTURE ONLY, VALUES NOT APPROVED.
 *
 * This object exists so the type system and the provider can prove
 * that every semantic role is defined for dark appearance and that
 * flipping the resolved mode needs no screen or convention changes.
 * Its values are the LIGHT values copied role-for-role as explicit
 * placeholders: nobody has designed or approved a dark palette, and
 * no value here is a design decision. The provider follows the
 * device appearance, so a dark-mode device resolves THIS theme —
 * and still renders the light colors, because the placeholders are
 * identical. Supplying real dark values is future design work
 * (docs/architecture.md, "Activating dark appearance").
 */
const darkColors: ThemeColors = { ...lightColors };

export interface Theme {
  /** The appearance this theme object describes. */
  mode: AppearanceMode;
  colors: ThemeColors;
  fontSizes: typeof fontSizes;
  fontWeights: typeof fontWeights;
  lineHeights: typeof lineHeights;
  spacing: typeof spacing;
  radii: typeof radii;
  borderWidths: typeof borderWidths;
  sizing: typeof sizing;
  elevation: typeof elevation;
  motion: typeof motion;
}

/** Non-color scales are appearance-independent and shared by both themes. */
const scales = {
  fontSizes,
  fontWeights,
  lineHeights,
  spacing,
  radii,
  borderWidths,
  sizing,
  elevation,
  motion,
};

export const lightTheme: Theme = {
  mode: "light",
  colors: lightColors,
  ...scales,
};

export const darkTheme: Theme = {
  mode: "dark",
  colors: darkColors,
  ...scales,
};

/** The single selection table the provider resolves appearances through. */
export const themes: Record<AppearanceMode, Theme> = {
  light: lightTheme,
  dark: darkTheme,
};

/**
 * Backwards-compatible alias from the P0.8 skeleton: the current
 * (light) theme. Prefer `lightTheme` / `themes` in new code.
 */
export const currentTheme: Theme = lightTheme;
