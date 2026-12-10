/**
 * Legacy palette constants (moved from Styles/colors.ts in P0.8).
 *
 * These exports are kept as compatibility aliases for the remaining
 * screens that have not migrated to useTheme(). They now resolve to
 * Heritage Day roles so those screens share the approved app palette.
 *
 * New code must NOT import these constants: consume semantic roles
 * via useTheme() (theme/ThemeProvider.tsx) instead. Screens drop
 * these imports as they migrate (docs/architecture.md records the
 * migration boundary).
 */
import { palette } from "./palette";

export const ButtonColor = palette.heritageDayHeader;
export const TitleColor = palette.heritageDayInk;
export const BackgroundColor = palette.heritageDayCanvas;
export const MainHighlightColor = palette.heritageDayHeader;
export const MainButtonColor = palette.heritageDaySurface;
export const TryLikeButtonColor = palette.heritageDayHeader;
