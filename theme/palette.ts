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
 * - Every value here already existed in the app before P0.10 (in
 *   theme/colors.ts or as a literal in a screen); P0.10 selected NO
 *   new colors. Adding a value here is a design decision and needs
 *   the same approval as any other palette change.
 */
export const palette = {
  /** Brand red: primary actions (version-gate), error text accents. */
  brandRed: "#C8102E",
  /** Brand navy: headers, headings, in-app primary actions. */
  brandNavy: "#0D4293",
  /** Slate blue: try/like action surfaces. */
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
