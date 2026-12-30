import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "../../components/AppText";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import type { User } from "../../types/models";
import { initials } from "./relationship";

export function UserRow({
  user,
  onPress,
  detail,
}: {
  user: User;
  onPress: () => void;
  detail?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${user.user_name}'s profile`}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
    >
      <Card
        color="surface"
        elevation="none"
        radius="md"
        padding="md"
        style={{
          minHeight: 72,
          borderColor: theme.colors.borderMuted,
          borderWidth: theme.borderWidths.thin,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.md,
        }}
      >
        <View
          accessible
          accessibilityLabel={`${initials(user.user_name)} initials`}
          style={{
            width: 44,
            height: 44,
            borderRadius: theme.radii.xxl,
            backgroundColor: theme.colors.highlight,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText variant="body" color="highlightText" weight="bold">
            {initials(user.user_name)}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <AppText weight="semibold">{user.user_name}</AppText>
          <AppText variant="bodySmall" color="textSecondary">
            @{user.user_name}
          </AppText>
          {detail && (
            <AppText variant="bodySmall" color="textSecondary">
              {detail}
            </AppText>
          )}
        </View>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={theme.colors.textSecondary}
          accessible={false}
        />
      </Card>
    </Pressable>
  );
}

export function SocialState({
  title,
  detail,
  loading = false,
  action,
}: {
  title: string;
  detail?: string;
  loading?: boolean;
  action?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        alignItems: "center",
        gap: theme.spacing.md,
        padding: theme.spacing.xl,
      }}
    >
      {loading && (
        <ActivityIndicator
          size="large"
          color={theme.colors.highlight}
          accessibilityLabel={title}
        />
      )}
      <AppText align="center" weight="semibold">
        {title}
      </AppText>
      {detail && (
        <AppText variant="bodySmall" color="textSecondary" align="center">
          {detail}
        </AppText>
      )}
      {action}
    </View>
  );
}
