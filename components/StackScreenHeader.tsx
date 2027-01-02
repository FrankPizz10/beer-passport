import React, { type ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";

/** One contextual Back, a route title, and at most one optional action. */
export function StackScreenHeader({
  title,
  backLabel,
  onBack,
  action,
}: {
  title: string;
  backLabel: string;
  onBack: () => void;
  action?: ReactNode;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= 1.5;
  const target = theme.sizing.minTouchTarget;

  return (
    <View
      testID="header-navigation-row"
      style={[styles.row, stacked && styles.stacked, { gap: theme.spacing.sm }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        style={({ pressed }) => [
          styles.back,
          {
            minHeight: target,
            minWidth: target,
            opacity: pressed ? theme.interactionOpacity.pressed : 1,
          },
        ]}
      >
        <Ionicons
          name="chevron-back"
          color={theme.colors.title}
          size={24}
          accessible={false}
        />
      </Pressable>
      <AppText
        variant="display"
        color="title"
        accessibilityRole="header"
        adjustsFontSizeToFit={stacked}
        numberOfLines={stacked ? (title.includes(" ") ? 2 : 1) : undefined}
        style={[
          styles.title,
          stacked && styles.stackedTitle,
          {
            ...theme.displayTextStyle,
          },
        ]}
      >
        {title}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  back: { alignItems: "center", justifyContent: "center" },
  title: { flexShrink: 1, flexGrow: 1 },
  stackedTitle: { flexGrow: 0, flexShrink: 0, alignSelf: "stretch" },
});
