import React from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText, type AppTextColorRole } from "../../components/AppText";
import { useTheme } from "../../theme/ThemeProvider";

export function BeerActionToggle({
  kind,
  selected,
  disabled,
  loading,
  onPress,
  accessibilityLabel,
  compact = false,
}: {
  kind: "tried" | "liked";
  selected: boolean;
  disabled: boolean;
  loading: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  compact?: boolean;
}) {
  const { colors, mode, sizing, interactionOpacity } = useTheme();
  const isTried = kind === "tried";
  const label = isTried
    ? selected
      ? "Tried"
      : "Try"
    : selected
      ? "Liked"
      : "Like";
  const fill = isTried ? colors.triedActionFill : colors.likedActionFill;
  const ink: AppTextColorRole = selected
    ? isTried
      ? "triedActionText"
      : "likedActionText"
    : "title";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled, busy: loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.control,
        compact ? styles.compact : styles.full,
        {
          minWidth: sizing.minTouchTarget,
          minHeight: sizing.minTouchTarget,
          borderColor: selected
            ? isTried
              ? colors.accentEarnedLine
              : fill
            : colors.border,
          backgroundColor: selected ? fill : colors.surface,
          opacity:
            disabled && !loading
              ? interactionOpacity.disabled
              : pressed && !disabled
                ? interactionOpacity.pressed
                : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={colors[ink]}
          size="small"
          accessible={false}
        />
      ) : isTried && selected ? (
        <Image
          testID="beer-detail-artwork-tried"
          source={
            mode === "light"
              ? require("../../assets/heritage/beer-detail/bd05-day.png")
              : require("../../assets/heritage/beer-detail/bd05-night.png")
          }
          resizeMode="contain"
          accessible={false}
          style={[styles.icon, { tintColor: colors[ink] }]}
        />
      ) : isTried ? (
        <Ionicons
          name="checkmark-circle-outline"
          size={24}
          color={colors[ink]}
          accessible={false}
        />
      ) : selected ? (
        <Image
          source={
            mode === "light"
              ? require("../../assets/heritage/home/ui03-day.png")
              : require("../../assets/heritage/home/ui03-night.png")
          }
          resizeMode="contain"
          accessible={false}
          style={[styles.icon, { tintColor: colors[ink] }]}
        />
      ) : (
        <Ionicons
          name="heart-outline"
          size={22}
          color={colors[ink]}
          accessible={false}
        />
      )}
      {!compact && (
        <AppText variant="button" color={ink}>
          {label}
        </AppText>
      )}
      {compact && selected && !loading && (
        <Ionicons
          name="checkmark-circle"
          size={14}
          color={colors[ink]}
          accessible={false}
          style={styles.selectedMark}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  control: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 12,
  },
  compact: { width: 48, padding: 2 },
  full: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 48,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 8,
  },
  icon: { width: 24, height: 24 },
  selectedMark: { position: "absolute", top: 2, right: 2 },
});
