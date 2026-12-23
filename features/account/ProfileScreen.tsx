import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "../../components/AppText";
import { Card } from "../../components/Card";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { useAuthContext } from "../../auth/AuthContext";
import type { ProfileProps } from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";

type DestinationRowProps = {
  accessibilityLabel: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
};

function DestinationRow({
  accessibilityLabel,
  icon,
  label,
  onPress,
}: DestinationRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
    >
      <Card
        color="surface"
        elevation="none"
        radius="md"
        padding="lg"
        style={{
          minHeight: theme.sizing.minTouchTarget,
          borderColor: theme.colors.borderMuted,
          borderWidth: theme.borderWidths.thin,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.md,
        }}
      >
        <Ionicons name={icon} size={20} color={theme.colors.title} />
        <AppText variant="body" color="textPrimary" style={{ flex: 1 }}>
          {label}
        </AppText>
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

function DestinationGroup({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText
        variant="body"
        weight="semibold"
        color="title"
        style={{ marginLeft: theme.spacing.xs }}
      >
        {title}
      </AppText>
      <View style={{ gap: theme.spacing.sm }}>{children}</View>
    </View>
  );
}

const ProfileScreen = (props: ProfileProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { user, profile } = useAuthContext();
  const profileName =
    user?.displayName ??
    (profile.status === "loaded" ? profile.profile.user_name : null) ??
    "Beer Passport member";
  const profileUsername =
    profile.status === "loaded" ? `@${profile.profile.user_name}` : null;

  return (
    <SafeAreaView
      edges={["top", "left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xxl,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.xxxl,
          gap: theme.spacing.xl,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ContextualBackButton
          label="Back"
          onPress={() => navigation.goBack()}
        />

        <View style={{ gap: theme.spacing.md }}>
          <AppText
            variant="display"
            color="title"
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
          >
            My profile
          </AppText>
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xl"
            style={{
              borderColor: theme.colors.borderMuted,
              borderWidth: theme.borderWidths.thin,
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xl,
            }}
          >
            <View
              accessible={false}
              style={{
                width: 56,
                height: 56,
                borderRadius: theme.radii.xxl,
                backgroundColor: theme.colors.highlight,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name="person-outline"
                size={28}
                color={theme.colors.highlightText}
                accessible={false}
              />
            </View>
            <View style={{ flex: 1, gap: theme.spacing.xs }}>
              <AppText variant="title" color="title">
                {profileName}
              </AppText>
              {profileUsername && (
                <AppText variant="bodySmall" color="textSecondary">
                  {profileUsername}
                </AppText>
              )}
              {user?.email && (
                <AppText variant="bodySmall" color="textSecondary">
                  {user.email}
                </AppText>
              )}
            </View>
          </Card>
        </View>

        <DestinationGroup title="My passport">
          <DestinationRow
            accessibilityLabel="Open tried beers and favorites"
            icon="beer-outline"
            label="Tried & favorites"
            onPress={() =>
              navigation.navigate("PassportTab", {
                screen: "YourBeers",
                pop: true,
              })
            }
          />
          <DestinationRow
            accessibilityLabel="Open collections"
            icon="albums-outline"
            label="Collections"
            onPress={() => navigation.navigate("AllCollections")}
          />
          <DestinationRow
            accessibilityLabel="Open badges"
            icon="ribbon-outline"
            label="Badges"
            onPress={() => navigation.navigate("YourBadges")}
          />
        </DestinationGroup>

        <DestinationGroup title="Friends">
          <DestinationRow
            accessibilityLabel="Open friends"
            icon="people-outline"
            label="My friends"
            onPress={() => navigation.navigate("Friends")}
          />
        </DestinationGroup>

        <DestinationGroup title="Account">
          <DestinationRow
            accessibilityLabel="Open account settings"
            icon="settings-outline"
            label="Account settings"
            onPress={() => navigation.navigate("Account")}
          />
        </DestinationGroup>
      </ScrollView>
    </SafeAreaView>
  );
};

export default ProfileScreen;
