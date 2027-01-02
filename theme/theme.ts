/**
 * Semantic themes (P0.10): the middle layer of the styling system.
 *
 *   palette (theme/palette.ts, raw values, theme-internal)
 *     → semantic themes (this file: role → palette reference)
 *       → components consume ONLY these roles via useTheme()
 *
 * Roles are named by PURPOSE, never by hue, so a future palette or
 * appearance change touches this mapping only. Heritage Day and
 * Heritage Night values are the approved palette in palette.ts.
 *
 * Roles without an approved value remain absent: `warning`, a
 * distinct `link` role, and an input background fill. Add them only
 * with a design decision that supplies real values.
 */
import { palette } from "./palette";
import {
  borderWidths,
  elevation,
  displayTextStyle,
  interactionOpacity,
  fontFamilies,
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
  /** Primary action color (Heritage header surface). */
  primary: string;
  /** Visible boundary for filled primary actions. */
  actionBorder: string;
  /** Text/icons on `primary`. */
  primaryText: string;
  /** Brand highlight: header bar, in-app primary actions (navy). */
  highlight: string;
  /** Text/icons on `highlight`. */
  highlightText: string;
  /** Heading and title text. */
  title: string;
  /** Heritage brand ink for contrast-paired decoration. */
  brandInk: string;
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
  /** Try/like action accent. */
  accentTryLike: string;
  /** Filled Tried and Liked toggle surfaces, paired with their own text. */
  triedActionFill: string;
  triedActionText: string;
  likedActionFill: string;
  likedActionText: string;
  /** Earned/achievement accent (gold). */
  accentEarned: string;
  /** Readable accent text on canvas and surfaces. */
  accentText: string;
  /** Gold linework for decoration and rules. */
  accentEarnedLine: string;
  /** Deep banner surface (Home hero, splash-adjacent headers). */
  banner: string;
  /** Text/icons on `banner`. */
  bannerText: string;
  /** Ink paired with earned gold decoration. */
  accentEarnedText: string;
  /** Success emphasis for confirmed positive outcomes. */
  success: string;
  /** Text paired with a success surface. */
  successText: string;
  /** Shadow color carried by the elevation presets. */
  shadow: string;
}

const lightColors: ThemeColors = {
  background: palette.heritageDayCanvas,
  surface: palette.heritageDaySurface,
  surfaceMuted: palette.heritageDaySurface,
  surfaceInverse: palette.heritageDayHeader,
  primary: palette.heritageDayHeader,
  actionBorder: palette.heritageDayHeader,
  primaryText: palette.heritageDayHeaderText,
  highlight: palette.heritageDayHeader,
  highlightText: palette.heritageDayHeaderText,
  title: palette.heritageDayInk,
  brandInk: palette.heritageDayInk,
  textPrimary: palette.heritageDayText,
  textSecondary: palette.heritageDayTextSecondary,
  textDisabled: palette.heritageDayTextSecondary,
  textInverse: palette.heritageDayHeaderText,
  danger: palette.heritageDayError,
  dangerText: palette.heritageDayCanvas,
  border: palette.heritageDayBoundary,
  borderMuted: palette.heritageDayBoundary,
  divider: palette.heritageDayBoundary,
  overlay: palette.overlayBlack,
  inputBorder: palette.heritageDayBoundary,
  inputPlaceholder: palette.heritageDayTextSecondary,
  accentTryLike: palette.heritageDayHeader,
  triedActionFill: palette.heritageDayEarned,
  triedActionText: palette.heritageDayInk,
  likedActionFill: palette.heritageDayHeader,
  likedActionText: palette.heritageDayCanvas,
  accentEarned: palette.heritageDayEarned,
  accentEarnedText: palette.heritageDayInk,
  accentText: palette.heritageDayInk,
  accentEarnedLine: palette.heritageDayGoldLine,
  banner: palette.heritageDayBanner,
  bannerText: palette.heritageDayBannerText,
  success: palette.heritageDaySuccess,
  successText: palette.heritageDayCanvas,
  shadow: palette.heritageDayInk,
};

const darkColors: ThemeColors = {
  background: palette.heritageNightCanvas,
  surface: palette.heritageNightSurface,
  surfaceMuted: palette.heritageNightSurface,
  surfaceInverse: palette.heritageNightHeader,
  primary: palette.heritageNightHeader,
  actionBorder: palette.heritageNightGoldLine,
  primaryText: palette.heritageNightHeaderText,
  highlight: palette.heritageNightHeader,
  highlightText: palette.heritageNightHeaderText,
  title: palette.heritageNightText,
  brandInk: palette.heritageNightInk,
  textPrimary: palette.heritageNightText,
  textSecondary: palette.heritageNightTextSecondary,
  textDisabled: palette.heritageNightTextSecondary,
  textInverse: palette.heritageNightHeaderText,
  danger: palette.heritageNightError,
  dangerText: palette.heritageNightCanvas,
  border: palette.heritageNightBoundary,
  borderMuted: palette.heritageNightBoundary,
  divider: palette.heritageNightBoundary,
  overlay: palette.overlayBlack,
  inputBorder: palette.heritageNightBoundary,
  inputPlaceholder: palette.heritageNightTextSecondary,
  accentTryLike: palette.heritageNightHeader,
  triedActionFill: palette.heritageNightGoldLine,
  triedActionText: palette.heritageNightInk,
  likedActionFill: palette.heritageNightText,
  likedActionText: palette.heritageNightInk,
  accentEarned: palette.heritageNightEarned,
  accentEarnedText: palette.heritageNightInk,
  accentText: palette.heritageNightGoldLine,
  accentEarnedLine: palette.heritageNightGoldLine,
  banner: palette.heritageNightBanner,
  bannerText: palette.heritageNightBannerText,
  success: palette.heritageNightSuccess,
  successText: palette.heritageNightCanvas,
  shadow: palette.heritageNightInk,
};

export interface Theme {
  /** The appearance this theme object describes. */
  mode: AppearanceMode;
  colors: ThemeColors;
  displayTextStyle: typeof displayTextStyle;
  interactionOpacity: typeof interactionOpacity;
  fontFamilies: typeof fontFamilies;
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
  displayTextStyle,
  interactionOpacity,
  fontFamilies,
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
