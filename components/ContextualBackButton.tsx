import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "./AppText";
import { useTheme } from "../theme/ThemeProvider";

export function ContextualBackButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors, interactionOpacity } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { opacity: pressed ? interactionOpacity.pressed : 1 },
      ]}
    >
      <Ionicons
        name="chevron-back"
        size={19}
        color={colors.title}
        accessible={false}
      />
      <AppText
        variant="bodySmall"
        weight="semibold"
        color="title"
        style={styles.label}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  label: { flexShrink: 1 },
});
