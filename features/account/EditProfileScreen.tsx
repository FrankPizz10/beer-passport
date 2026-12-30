import React from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { EditProfileProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { SocialBackButton } from "../social/SocialBackButton";
import { SocialState } from "../social/SocialPrimitives";

/** Shared destination until the server supports authenticated username changes. */
export default function EditProfileScreen(props: EditProfileProps) {
  const navigation = useNavigation<EditProfileProps["navigation"]>();
  const theme = useTheme();
  const { profile, retryProfile } = useAuthContext();
  const routes = props.navigation.getState().routes;
  const previous =
    routes[routes.findIndex((route) => route.key === props.route.key) - 1]
      ?.name;
  const backLabel =
    previous === "Account"
      ? "Account settings"
      : previous === "Profile"
        ? "Profile"
        : "Back";
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={{ padding: theme.spacing.xl, gap: theme.spacing.lg }}>
        <SocialBackButton
          label={backLabel}
          onPress={() => navigation.goBack()}
        />
        <AppText variant="display" color="title" accessibilityRole="header">
          Edit profile
        </AppText>
        {profile.status === "loaded" ? (
          <Card
            color="surface"
            elevation="none"
            padding="lg"
            style={{ gap: theme.spacing.sm }}
          >
            <AppText weight="semibold">Username</AppText>
            <AppText color="title">@{profile.profile.user_name}</AppText>
            <AppText color="textSecondary">
              Username changes are currently unavailable.
            </AppText>
          </Card>
        ) : profile.status === "loading" || profile.status === "idle" ? (
          <SocialState title="Loading your profile" loading />
        ) : (
          <SocialState
            title="Your profile is unavailable"
            action={
              <Button
                label="Retry"
                accessibilityLabel="Retry loading your profile"
                variant="highlight"
                onPress={retryProfile}
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}
