/**
 * Legacy palette constants (moved from Styles/colors.ts in P0.8).
 *
 * These exports are kept for the existing screens that import them
 * directly (25 files at the P0.10 inventory); their values are now
 * sourced from the primitive palette (theme/palette.ts) so there is
 * exactly one place each raw value is written down. The values are
 * unchanged — they are the colors the app has always used.
 *
 * New code must NOT import these constants: consume semantic roles
 * via useTheme() (theme/ThemeProvider.tsx) instead. Screens drop
 * these imports as they migrate (docs/architecture.md records the
 * migration boundary).
 */
import { palette } from "./palette";

export const ButtonColor = palette.brandRed;
export const TitleColor = palette.brandNavy;
export const BackgroundColor = palette.white;
export const MainHighlightColor = palette.brandNavy;
export const MainButtonColor = palette.grayBlue;
export const TryLikeButtonColor = palette.slateBlue;
