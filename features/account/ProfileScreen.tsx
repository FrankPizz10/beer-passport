import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStackedControls } from "../../components/ResponsiveControlRow";
import { AppText } from "../../components/AppText";
import { Card } from "../../components/Card";
import { StackScreenHeader } from "../../components/StackScreenHeader";
import { useAuthContext } from "../../auth/AuthContext";
import type { ProfileProps } from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";
import { SocialArtwork } from "../social/SocialArtwork";
import { ProfileStats } from "../social/ProfileStats";
import { useYourBeers } from "../library/useYourBeers";
import { useYourBadges } from "../library/useYourBadges";
import { EarnedBadgeStamp } from "../../components/EarnedBadgeStamp";
import { BeerArtwork } from "../../components/BeerArtwork";
import { BeerDetailArtwork } from "../catalog/BeerDetailArtwork";
import { SocialState } from "../social/SocialPrimitives";
import { initials } from "../social/relationship";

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
        <Ionicons
          name={icon}
          size={20}
          color={theme.colors.title}
          accessible={false}
        />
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
  const stacked = useStackedControls();
  const { user, profile } = useAuthContext();
  const ownId = profile.status === "loaded" ? profile.profile.id : undefined;
  const { triedQuery, likedQuery, triedBeers, likedBeers } =
    useYourBeers(ownId);
  const badges = useYourBadges(undefined, ownId !== undefined);
  const earned = badges.isSuccess
    ? badges.data.filter((b) => b.earned)
    : undefined;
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
        <StackScreenHeader
          title="My profile"
          backLabel="Go back"
          onBack={() => navigation.goBack()}
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Account settings"
              onPress={() => navigation.navigate("Account")}
              style={{
                minWidth: theme.sizing.minTouchTarget,
                minHeight: theme.sizing.minTouchTarget,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SocialArtwork name="settings" size={44} />
            </Pressable>
          }
        />
        <View style={{ gap: theme.spacing.md }}>
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xl"
            style={{
              borderColor: theme.colors.borderMuted,
              borderWidth: theme.borderWidths.thin,
              flexDirection: stacked ? "column" : "row",
              alignItems: stacked ? "flex-start" : "center",
              gap: theme.spacing.xl,
            }}
          >
            <View
              accessible={false}
              style={{
                width: 56,
                height: 56,
                borderRadius: theme.radii.xxl,
                backgroundColor: theme.colors.surfaceMuted,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText
                variant="title"
                color="title"
                adjustsFontSizeToFit
                numberOfLines={1}
                align="center"
                style={{ width: 48 }}
              >
                {initials(profileName)}
              </AppText>
            </View>
            <View
              style={{
                flex: stacked ? undefined : 1,
                alignSelf: stacked ? "stretch" : undefined,
                gap: theme.spacing.xs,
              }}
            >
              <AppText variant="title" color="title">
                {profileName}
              </AppText>
              {profileUsername && (
                <AppText variant="bodySmall" color="textSecondary">
                  {profileUsername}
                </AppText>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
                style={{
                  minHeight: theme.sizing.minTouchTarget,
                  minWidth: theme.sizing.minTouchTarget,
                  alignSelf: "flex-start",
                  justifyContent: "center",
                }}
                onPress={() => navigation.navigate("EditProfile")}
              >
                <AppText color="title" weight="semibold">
                  Edit profile
                </AppText>
              </Pressable>
            </View>
          </Card>
        </View>

        <ProfileStats
          tried={triedQuery.isSuccess ? triedBeers?.length : undefined}
          likes={likedQuery.isSuccess ? likedBeers?.length : undefined}
          badges={earned?.length}
        />
        <DestinationGroup title="Earned visas">
          {badges.isError ? (
            <SocialState
              title="Stamps unavailable"
              action={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading stamps"
                  style={{
                    minHeight: theme.sizing.minTouchTarget,
                    minWidth: theme.sizing.minTouchTarget,
                    alignSelf: "flex-start",
                    justifyContent: "center",
                  }}
                  onPress={() => void badges.refetch()}
                >
                  <AppText color="title">Retry</AppText>
                </Pressable>
              }
            />
          ) : badges.isPending ? (
            <SocialState title="Loading stamps" loading />
          ) : earned?.length ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: theme.spacing.sm,
              }}
            >
              {earned.slice(0, 3).map((b) => (
                <EarnedBadgeStamp
                  key={b.id}
                  name={b.collection.name}
                  onPress={() =>
                    navigation.navigate("Collection", {
                      collection_id: b.collection.id,
                    })
                  }
                />
              ))}
            </View>
          ) : (
            <SocialState title="No earned stamps yet" />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all in Passport"
            style={{
              minHeight: theme.sizing.minTouchTarget,
              minWidth: theme.sizing.minTouchTarget,
              alignSelf: "flex-start",
              justifyContent: "center",
            }}
            onPress={() =>
              navigation.navigate("PassportTab", {
                screen: "YourBeers",
                pop: true,
              })
            }
          >
            <AppText color="title" weight="semibold">
              View all
            </AppText>
          </Pressable>
        </DestinationGroup>
        <DestinationGroup title="Recent beers">
          {triedQuery.isError ? (
            <SocialState
              title="Tried beers unavailable"
              action={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading tried beers"
                  style={{
                    minHeight: theme.sizing.minTouchTarget,
                    minWidth: theme.sizing.minTouchTarget,
                    alignSelf: "flex-start",
                    justifyContent: "center",
                  }}
                  onPress={() => void triedQuery.refetch()}
                >
                  <AppText color="title">Retry</AppText>
                </Pressable>
              }
            />
          ) : triedQuery.isPending ? (
            <SocialState title="Loading tried beers" loading />
          ) : triedBeers?.length ? (
            triedBeers.slice(0, 5).map((beer) => (
              <Pressable
                key={beer.id}
                accessibilityRole="button"
                onPress={() =>
                  navigation.navigate("Beer", { beer_id: beer.id })
                }
              >
                <Card
                  color="surface"
                  elevation="none"
                  padding="md"
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: theme.spacing.md,
                  }}
                >
                  <BeerArtwork size={56} />
                  <AppText weight="semibold" style={{ flex: 1 }}>
                    {beer.name}
                  </AppText>
                  <BeerDetailArtwork name="tried" size={24} />
                </Card>
              </Pressable>
            ))
          ) : (
            <SocialState title="No tried beers yet" />
          )}
        </DestinationGroup>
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
