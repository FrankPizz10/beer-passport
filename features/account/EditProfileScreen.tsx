import React from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { EditProfileProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ScreenLayout } from "../../components/ScreenLayout";
import { useTheme } from "../../theme/ThemeProvider";
import { SocialBackButton } from "../social/SocialBackButton";
import { SocialState } from "../social/SocialPrimitives";
import { initials } from "../social/relationship";
import { PrivacyControl } from "./PrivacyControl";

/** Shared destination. Username and avatar writes await their approved contracts. */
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
    <ScreenLayout
      containerStyle={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.xxl,
        gap: theme.spacing.lg,
      }}
    >
      <SocialBackButton label={backLabel} onPress={() => navigation.goBack()} />
      <AppText
        variant="display"
        color="title"
        accessibilityRole="header"
        style={{ fontFamily: theme.fontFamilies.display }}
      >
        Edit profile
      </AppText>
      {profile.status === "loaded" ? (
        <>
          <Card
            color="surface"
            elevation="none"
            padding="lg"
            radius="lg"
            style={{ gap: theme.spacing.lg }}
          >
            <View
              accessible
              accessibilityLabel={`${initials(profile.profile.user_name)} initials`}
              style={{
                width: 80,
                height: 80,
                borderRadius: theme.radii.xxl,
                backgroundColor: theme.colors.highlight,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText variant="display" color="highlightText">
                {initials(profile.profile.user_name)}
              </AppText>
            </View>
            <View style={{ gap: theme.spacing.sm }}>
              <AppText weight="semibold">Username</AppText>
              <AppText color="title">@{profile.profile.user_name}</AppText>
              <AppText color="textSecondary">
                Username changes are currently unavailable.
              </AppText>
            </View>
          </Card>
          <Card color="surface" elevation="none" padding="lg" radius="lg">
            <PrivacyControl />
          </Card>
        </>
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
    </ScreenLayout>
  );
}
