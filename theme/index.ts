/**
 * theme/ — the styling boundary (P0.8 skeleton).
 *
 * Owns: the legacy palette constants (colors.ts), the shared style
 * objects built on them (styles.ts), the theme token structure
 * (theme.ts), and the provider/hook components consume (ThemeProvider
 * / useTheme). P0.10 owns the full styling-system architecture and
 * migration; see docs/architecture.md for the handoff boundary.
 */
export { ThemeProvider, useTheme } from "./ThemeProvider";
export { currentTheme, type Theme, type ThemeColors } from "./theme";
