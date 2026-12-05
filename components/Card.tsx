/**
 * Card (P0.10): the shared surface primitive.
 *
 * A themed container: background from a surface color role,
 * padding/radius from the scales, shadow from an elevation preset.
 * With its defaults (surfaceMuted + card elevation + sm radius +
 * md padding) it reproduces the legacy `basicCard` treatment from
 * theme/styles.ts exactly; the floating update banner uses
 * surface + raised instead. Props accept token KEYS only.
 */
import React, { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import type { ThemeColors } from "../theme/theme";
import type { ElevationKey, RadiusKey, SpacingKey } from "../theme/tokens";

/** The surface roles a card may sit on. */
export type CardColorRole = "surface" | "surfaceMuted" | "surfaceInverse";

interface CardProps {
  color?: CardColorRole;
  elevation?: ElevationKey;
  radius?: RadiusKey;
  padding?: SpacingKey;
  /** Layout overrides only (margin, size); colors/elevation are tokens. */
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children: ReactNode;
}

export function Card({
  color = "surfaceMuted",
  elevation: elevationKey = "card",
  radius = "sm",
  padding = "md",
  style,
  accessibilityLabel,
  children,
}: CardProps) {
  const theme = useTheme();
  const backgroundRole: keyof ThemeColors = color;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          backgroundColor: theme.colors[backgroundRole],
          borderRadius: theme.radii[radius],
          padding: theme.spacing[padding],
        },
        theme.elevation[elevationKey],
        style,
      ]}
    >
      {children}
    </View>
  );
}
