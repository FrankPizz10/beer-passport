/**
 * Primitive palette (P0.10): the raw color values that exist in the
 * app, named by hue, in one place.
 *
 * This is the BOTTOM layer of the styling system:
 *
 *   palette (raw values, this file — theme-internal)
 *     → semantic themes (theme/theme.ts: role → palette reference)
 *       → components consume ONLY semantic roles via useTheme()
 *
 * Rules:
 * - Nothing outside `theme/` imports this file. Screens and shared
 *   components consume semantic roles, never raw values, so a future
 *   palette or appearance change touches the semantic mapping only.
 * - `heritage*` values are the approved Heritage Day/Night semantic
 *   palette, synced to the Heritage artwork in the Dec 2026 design
 *   session (the Primary Flow Concept and the Design Assets library
 *   are the visual source of truth; docs/heritage-theme.md is the
 *   canonical palette and typography sheet). Older values remain for
 *   unmigrated legacy screens and `theme/colors.ts`; do not use those
 *   values in new themed code.
 */
export const palette = {
  heritageDayCanvas: "#FAF7F1",
  heritageDaySurface: "#FFFCF5",
  heritageDayHeader: "#142F44",
  heritageDayInk: "#142F44",
  heritageDayText: "#1C2732",
  heritageDayTextSecondary: "#586572",
  heritageDayEarned: "#D5B06B",
  heritageDayError: "#A6313B",
  heritageDaySuccess: "#28634C",
  heritageDayBoundary: "#93846C",
  heritageDayBanner: "#081723",
  heritageDayBannerText: "#FAF7F1",
  heritageDayGoldLine: "#9E6E18",
  heritageNightCanvas: "#081723",
  heritageNightSurface: "#142F44",
  heritageNightHeader: "#142F44",
  heritageNightInk: "#142F44",
  heritageNightText: "#FAF7F1",
  heritageNightTextSecondary: "#C0C7C8",
  heritageNightEarned: "#EECC70",
  heritageNightError: "#FF9C9C",
  heritageNightSuccess: "#82C6A2",
  heritageNightBoundary: "#65717A",
  heritageNightBanner: "#142F44",
  heritageNightBannerText: "#FAF7F1",
  heritageNightGoldLine: "#D5B06B",
  heritageDayHeaderText: "#FAF7F1",
  heritageNightHeaderText: "#FAF7F1",
  /**
   * Beer pour amber from the Heritage artwork. Decorative only:
   * glass and pour illustration accents, never text or state.
   */
  heritageAmber: "#F1A104",
  /** Legacy brand red, retained for unmigrated screens. */
  brandRed: "#C8102E",
  /** Legacy brand navy, retained for unmigrated screens. */
  brandNavy: "#0D4293",
  /** Legacy slate blue, retained for unmigrated screens. */
  slateBlue: "#6A5ACD",
  /** Gray-blue: muted surfaces (cards, badges, secondary buttons). */
  grayBlue: "#B4BCC9",
  /** Dark gray: inverse surfaces (connectivity banner, notices). */
  darkGray: "#424242",
  white: "white",
  black: "black",
  gray: "gray",
  /** Named red: form errors and the destructive (delete) action. */
  red: "red",
  /** Gold: earned/achievement accents (badges, stars). */
  gold: "gold",
  /** Modal scrim: black at 50% opacity. */
  overlayBlack: "rgba(0,0,0,0.5)",
} as const;

export type PaletteKey = keyof typeof palette;
