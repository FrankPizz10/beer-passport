/**
 * ThemeProvider (P0.8 skeleton; P0.10 owns the full system).
 *
 * Establishes the consumption boundary for theme tokens: components
 * below this provider read the theme via useTheme(). Today the
 * provider is a deliberate passthrough — it supplies `currentTheme`
 * (the legacy palette, role-mapped in theme/theme.ts) and renders its
 * children unchanged, so appearance is exactly what it was before the
 * boundary existed. P0.10 will grow this into the real system
 * (token sets, variants, accessibility states) behind the same hook.
 */
import React, { createContext, useContext, type ReactNode } from "react";
import { currentTheme, type Theme } from "./theme";

const ThemeContext = createContext<Theme>(currentTheme);

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeContext.Provider value={currentTheme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
