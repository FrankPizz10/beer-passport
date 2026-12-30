import React from "react";
import { View } from "react-native";
import { AppText } from "../../components/AppText";
import { HomeArtwork } from "../home/HomeArtwork";
import { useTheme } from "../../theme/ThemeProvider";

export function ProfileStats({
  tried,
  likes,
  badges,
}: {
  tried?: number;
  likes?: number;
  badges?: number;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-around",
        paddingVertical: theme.spacing.md,
      }}
    >
      {(
        [
          ["tried", "Tried", tried],
          ["likes", "Likes", likes],
          ["badges", "Badges", badges],
        ] as const
      ).map(([art, label, count]) => (
        <View key={art} style={{ alignItems: "center", gap: theme.spacing.xs }}>
          <HomeArtwork name={art} size={32} />
          <AppText variant="title" color="title">
            {count ?? "—"}
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}
