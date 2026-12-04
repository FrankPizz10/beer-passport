/**
 * Theme token structure (P0.8 skeleton; P0.10 owns the full system).
 *
 * This file defines the SHAPE of the theme the app will consume and
 * maps it onto the palette constants that already exist in
 * theme/colors.ts. No values were selected or changed here: every
 * role below resolves to exactly the color the app has always used.
 * P0.10 will replace the mapping with the designed token set (and add
 * typography, spacing, radii, and motion categories) without changing
 * the consumption pattern: components read tokens through useTheme()
 * (theme/ThemeProvider.tsx) or import the shared styles in
 * theme/styles.ts, never raw hex values.
 */
import {
  BackgroundColor,
  ButtonColor,
  MainButtonColor,
  MainHighlightColor,
  TitleColor,
  TryLikeButtonColor,
} from "./colors";

/**
 * Semantic color roles. The categories are the contract; the values
 * behind them are P0.10's decision. Roles are named by purpose, not
 * by hue, so a future palette change touches this mapping only.
 */
export interface ThemeColors {
  /** Primary action surfaces (buttons, calls to action). */
  primary: string;
  /** Headings and title text. */
  title: string;
  /** Default screen background. */
  background: string;
  /** Brand highlight (headers, key accents). */
  highlight: string;
  /** Secondary button surfaces. */
  buttonSecondary: string;
  /** Try/like action accent. */
  accentTryLike: string;
}

export interface Theme {
  colors: ThemeColors;
}

/** The current theme: the legacy palette, role-mapped, unchanged. */
export const currentTheme: Theme = {
  colors: {
    primary: ButtonColor,
    title: TitleColor,
    background: BackgroundColor,
    highlight: MainHighlightColor,
    buttonSecondary: MainButtonColor,
    accentTryLike: TryLikeButtonColor,
  },
};
