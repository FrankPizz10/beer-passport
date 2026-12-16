import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "./AppText";
import { useTheme } from "../theme/ThemeProvider";

export function EarnedBadgeStamp({
  name,
  onPress,
}: {
  name: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View earned ${name} badge`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.stamp,
        {
          backgroundColor: colors.surface,
          borderColor: colors.accentEarnedLine,
          opacity: pressed ? 0.76 : 1,
        },
      ]}
    >
      <Ionicons
        name="ribbon-outline"
        color={colors.accentEarnedLine}
        size={34}
        accessible={false}
      />
      <AppText
        variant="bodySmall"
        color="title"
        weight="semibold"
        align="center"
        style={styles.name}
      >
        {name}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stamp: {
    width: 121,
    minHeight: 126,
    padding: 10,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
  },
  name: { flexShrink: 1 },
});
