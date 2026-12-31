/**
 * AppText (P0.10): the shared text primitive.
 *
 * Renders text from the theme's typography scale and semantic
 * color roles — never raw sizes or hex values. Props accept token
 * KEYS (a variant, a color role, a weight key), so an arbitrary
 * value fails typechecking at this boundary. A `style` override
 * remains available for genuinely local layout (e.g. the legacy
 * Dimensions-relative sizes some screens still compute); color and
 * weight should come from tokens even then.
 *
 * Accessibility: pass `accessibilityRole="header"` for headings,
 * mirroring the version-gate screens' established contract.
 */
import React, { type ReactNode } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import type { ThemeColors } from "../theme/theme";
import type { FontWeightKey } from "../theme/tokens";

export type AppTextVariant =
  "display" | "title" | "body" | "bodySmall" | "button" | "plain";
export type AppTextColorRole = keyof ThemeColors;

interface AppTextProps {
  variant?: AppTextVariant;
  /** Semantic color role; defaults to body text (`textPrimary`). */
  color?: AppTextColorRole;
  /** Weight override, as a token key. */
  weight?: FontWeightKey;
  align?: TextStyle["textAlign"];
  style?: StyleProp<TextStyle>;
  accessibilityRole?: "header" | "text";
  accessibilityLabel?: string;
  maxFontSizeMultiplier?: number;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  testID?: string;
  onTextLayout?: React.ComponentProps<typeof Text>["onTextLayout"];
  children: ReactNode;
}

export function AppText({
  variant = "body",
  color = "textPrimary",
  weight,
  align,
  style,
  accessibilityRole,
  accessibilityLabel,
  maxFontSizeMultiplier,
  numberOfLines,
  adjustsFontSizeToFit,
  testID,
  onTextLayout,
  children,
}: AppTextProps) {
  const theme = useTheme();

  const variantStyle: TextStyle = (() => {
    switch (variant) {
      case "display":
        return {
          fontSize: theme.fontSizes.display,
          fontWeight: theme.fontWeights.bold,
        };
      case "title":
        return {
          fontSize: theme.fontSizes.title,
          fontWeight: theme.fontWeights.bold,
        };
      case "bodySmall":
        return {
          fontSize: theme.fontSizes.bodySmall,
          lineHeight: theme.lineHeights.bodySmall,
          fontWeight: theme.fontWeights.regular,
        };
      case "body":
        return {
          fontSize: theme.fontSizes.body,
          lineHeight: theme.lineHeights.body,
          fontWeight: theme.fontWeights.regular,
        };
      case "button":
        // Button labels set no line height today (gate screens);
        // the variant carries size + weight only.
        return {
          fontSize: theme.fontSizes.body,
          fontWeight: theme.fontWeights.bold,
        };
      case "plain":
        // No step: for legacy Dimensions-relative text whose
        // rendered size must not change (SimpleCard, Badge). The
        // caller supplies fontSize via `style`; tokens still own
        // the color and the weight.
        return {
          fontWeight: theme.fontWeights.regular,
        };
    }
  })();

  return (
    <Text
      style={[
        variantStyle,
        { color: theme.colors[color] },
        weight !== undefined ? { fontWeight: theme.fontWeights[weight] } : null,
        align !== undefined ? { textAlign: align } : null,
        style,
      ]}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      testID={testID}
      onTextLayout={onTextLayout}
    >
      {children}
    </Text>
  );
}
