import React from "react";
import { Pressable } from "react-native";
import { AppText } from "../../components/AppText";
import { useTheme } from "../../theme/ThemeProvider";
import { SocialArtwork } from "./SocialArtwork";

export function SocialBackButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        alignSelf: "flex-start",
        minHeight: theme.sizing.minTouchTarget,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.xs,
      }}
    >
      <SocialArtwork name="back" size={28} />
      <AppText variant="bodySmall" weight="semibold" color="title">
        {label}
      </AppText>
    </Pressable>
  );
}
