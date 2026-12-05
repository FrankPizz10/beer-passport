/**
 * ThemeProvider (P0.10): the single place the active theme is
 * selected for the whole tree.
 *
 * Components below this provider read the resolved theme via
 * useTheme() and the resolved appearance via useAppearanceMode();
 * they consume semantic roles only and never branch on appearance
 * themselves. That is what makes a future dark appearance a
 * provider-level change instead of a screen-level one.
 *
 * Resolution today: the `appearance` prop, defaulting to "light".
 * The app entry (app/AppProviders.tsx) passes nothing, so the app
 * renders exactly the light appearance it always has. Two future
 * inputs are documented in docs/architecture.md ("Activating dark
 * appearance") and deliberately NOT wired here yet, because both
 * are product decisions: the device appearance (React Native
 * Appearance / useColorScheme) and a persisted user preference.
 * When one is approved, it is resolved HERE and passed as the
 * `appearance` prop; no screen changes.
 */
import React, {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { lightTheme, themes, type AppearanceMode, type Theme } from "./theme";

interface ThemeContextValue {
  theme: Theme;
  mode: AppearanceMode;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: lightTheme,
  mode: "light",
});

interface ThemeProviderProps {
  /**
   * The appearance to resolve. Defaults to "light" — the app's
   * only approved appearance today. "dark" resolves the structural
   * dark theme (placeholder values, NOT an approved palette; see
   * theme/theme.ts) and exists so the selection path is real and
   * tested before any dark design work lands.
   */
  appearance?: AppearanceMode;
  children: ReactNode;
}

export function ThemeProvider({
  appearance = "light",
  children,
}: ThemeProviderProps) {
  const value = useMemo<ThemeContextValue>(
    () => ({ theme: themes[appearance], mode: appearance }),
    [appearance],
  );
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext).theme;
}

export function useAppearanceMode(): AppearanceMode {
  return useContext(ThemeContext).mode;
}
