/**
 * ThemeProvider (P0.10): the single place the active theme is
 * selected for the whole tree.
 *
 * Components below this provider read the resolved theme via
 * useTheme() and the resolved appearance via useAppearanceMode();
 * they consume semantic roles only and never branch on appearance
 * themselves. That is what makes appearance a provider-level
 * concern instead of a screen-level one.
 *
 * Resolution — exactly one place (this provider), in precedence
 * order:
 *   1. The explicit `appearance` prop, when provided. This is the
 *      override seam: tests use it, and a future persisted user
 *      preference will be passed here.
 *   2. The device appearance, via React Native's useColorScheme().
 *   3. "light", when the system reports no preference
 *      (null/undefined).
 *
 * The app entry (app/AppProviders.tsx) passes nothing, so the app
 * follows the device appearance and selects the approved Heritage
 * Day or Heritage Night palette.
 */
import React, {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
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
   * Explicit appearance override. When omitted, the provider
   * resolves the device appearance (useColorScheme), falling back
   * to "light" when the system reports none.
   */
  appearance?: AppearanceMode;
  children: ReactNode;
}

export function ThemeProvider({ appearance, children }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const mode: AppearanceMode =
    appearance ?? (systemScheme === "dark" ? "dark" : "light");
  const value = useMemo<ThemeContextValue>(
    () => ({ theme: themes[mode], mode }),
    [mode],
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
