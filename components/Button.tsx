/**
 * Button (P0.10): the shared action primitive.
 *
 * Variants map to semantic color roles — the app historically uses
 * two action colors, and both stay available without a design
 * decision: `primary` is the brand red (version-gate actions),
 * `highlight` is the brand navy (in-app primary actions, headers),
 * `danger` is the destructive red, and `ghost` is a text-only
 * action in the title color. All sizing comes from tokens,
 * including the 48pt minimum touch target the gate screens
 * established as the accessibility contract.
 *
 * States:
 * - `loading`: shows an ActivityIndicator in the variant's text
 *   color, blocks presses, and reports `busy` + `disabled`
 *   accessibility state (the gate's "check again" behavior).
 * - `disabled`: blocks presses and uses the shared disabled treatment.
 */
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import type { ThemeColors } from "../theme/theme";
import { AppText } from "./AppText";

export type ButtonVariant =
  "primary" | "highlight" | "danger" | "ghost" | "earned";

const VARIANT_COLORS: Record<
  ButtonVariant,
  { background: keyof ThemeColors | null; text: keyof ThemeColors }
> = {
  earned: { background: "accentEarned", text: "accentEarnedText" },
  primary: { background: "primary", text: "primaryText" },
  highlight: { background: "highlight", text: "highlightText" },
  danger: { background: "danger", text: "dangerText" },
  ghost: { background: null, text: "title" },
};

interface ButtonProps {
  icon?: React.ReactNode;
  variant?: ButtonVariant;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** Required: every action carries an explicit accessible label. */
  accessibilityLabel: string;
  /** Label announced while `loading` (defaults to accessibilityLabel). */
  loadingAccessibilityLabel?: string;
  /** Optional hint describing the result of activating the button. */
  accessibilityHint?: string;
  /** Exposes toggle/selection state for controls represented as buttons. */
  selected?: boolean;
  /** Layout overrides only (margins, width); colors/sizing are tokens. */
  style?: StyleProp<ViewStyle>;
}

export function Button({
  icon,
  variant = "primary",
  label,
  onPress,
  disabled = false,
  loading = false,
  accessibilityLabel,
  loadingAccessibilityLabel,
  accessibilityHint,
  selected,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const colors = VARIANT_COLORS[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.base,
        icon ? styles.withIcon : null,
        {
          minHeight: theme.sizing.minTouchTarget,
          paddingHorizontal: theme.spacing.xxxl,
          paddingVertical: theme.spacing.lg,
          borderRadius: theme.radii.md,
        },
        colors.background !== null
          ? { backgroundColor: theme.colors[colors.background] }
          : null,
        variant === "primary" || variant === "highlight"
          ? {
              borderWidth: theme.borderWidths.thin,
              borderColor: theme.colors.actionBorder,
            }
          : null,
        {
          opacity:
            inactive && !loading
              ? theme.interactionOpacity.disabled
              : pressed && !inactive
                ? theme.interactionOpacity.pressed
                : 1,
        },
        style,
      ]}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityLabel={
        loading
          ? (loadingAccessibilityLabel ?? accessibilityLabel)
          : accessibilityLabel
      }
      accessibilityState={{
        disabled: inactive,
        busy: loading,
        ...(selected === undefined ? {} : { selected }),
      }}
    >
      {loading ? (
        // No label on the spinner itself: the button's label (the
        // loading label while busy) plus its busy state announce
        // the state once, not twice.
        <ActivityIndicator color={theme.colors[colors.text]} />
      ) : (
        <>
          {icon}
          <AppText
            variant="button"
            color={colors.text}
            weight={variant === "ghost" ? "semibold" : "bold"}
            style={styles.label}
          >
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  withIcon: { flexDirection: "row", gap: 8 },
  label: { flexShrink: 1, textAlign: "center" },
  base: {
    alignItems: "center",
    justifyContent: "center",
  },
});
