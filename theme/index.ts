/**
 * theme/ — the styling boundary (P0.10 full system).
 *
 * Layers, in dependency order:
 * - palette.ts: the raw color values (theme-internal; nothing
 *   outside theme/ imports it).
 * - tokens.ts: the non-color scales (typography, spacing, radii,
 *   borders, sizing, elevation, motion) as closed `as const` sets.
 * - theme.ts: the semantic themes — roles mapped onto the palette,
 *   for both appearances (dark values are structural placeholders,
 *   not an approved palette).
 * - ThemeProvider.tsx: the single selection point; useTheme() /
 *   useAppearanceMode() are the consumption pattern.
 * - colors.ts / styles.ts: the legacy surface (P0.8), kept for
 *   unmigrated screens; new code does not import them.
 *
 * The full styling chapter lives in docs/architecture.md.
 */
export { ThemeProvider, useTheme, useAppearanceMode } from "./ThemeProvider";
export {
  currentTheme,
  darkTheme,
  lightTheme,
  themes,
  type AppearanceMode,
  type Theme,
  type ThemeColors,
} from "./theme";
export type {
  BorderWidthKey,
  ElevationKey,
  FontSizeKey,
  FontWeightKey,
  LineHeightKey,
  MotionDurationKey,
  RadiusKey,
  SizingKey,
  SpacingKey,
} from "./tokens";
