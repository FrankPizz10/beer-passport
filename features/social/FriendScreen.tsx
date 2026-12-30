import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { FriendsProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { SocialBackButton } from "./SocialBackButton";
import { useTheme } from "../../theme/ThemeProvider";
import { fetchFriends } from "../../api/legacyRequests";
import type { User } from "../../types/models";
import { SocialState, UserRow } from "./SocialPrimitives";
import { SocialArtwork } from "./SocialArtwork";
import { useAuthContext } from "../../auth/AuthContext";

export default function FriendScreen(props: FriendsProps) {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { profile } = useAuthContext();
  const ownId = profile.status === "loaded" ? profile.profile.id : undefined;
  const [friends, setFriends] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const routes = props.navigation.getState().routes;
  const currentIndex = routes.findIndex(({ key }) => key === props.route.key);
  const previous = routes[currentIndex - 1]?.name;
  const backLabel =
    previous === "Notifications"
      ? "Updates"
      : previous === "Profile"
        ? "Profile"
        : previous === "Home"
          ? "Home"
          : "Back";
  const load = useCallback(
    async (isActive: () => boolean = () => true) => {
      setLoading(true);
      setError(false);
      try {
        const rows = await fetchFriends();
        if (isActive())
          setFriends(
            rows.map((row) =>
              row.user_1 === ownId
                ? row.users_friends_user_2Tousers
                : row.users_friends_user_1Tousers,
            ),
          );
      } catch {
        if (isActive()) setError(true);
      } finally {
        if (isActive()) setLoading(false);
      }
    },
    [ownId],
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void fetchFriends()
        .then((rows) => {
          if (active)
            setFriends(
              rows.map((row) =>
                row.user_1 === ownId
                  ? row.users_friends_user_2Tousers
                  : row.users_friends_user_1Tousers,
              ),
            );
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [ownId]),
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.xxxl,
          gap: theme.spacing.lg,
        }}
      >
        <SocialBackButton
          label={backLabel}
          onPress={() => navigation.goBack()}
        />
        <View style={{ gap: theme.spacing.xs }}>
          <SocialArtwork name="friends" size={48} />
          <AppText variant="display" color="title" accessibilityRole="header">
            Friends
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
            People in your passport circle
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Find friends"
          onPress={() => navigation.navigate("SearchUsers")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.md,
            padding: theme.spacing.md,
            backgroundColor: theme.colors.surface,
            borderRadius: theme.radii.md,
            borderColor: theme.colors.borderMuted,
            borderWidth: theme.borderWidths.thin,
          }}
        >
          <SocialArtwork name="search" />
          <AppText color="title" weight="semibold">
            Search people
          </AppText>
        </Pressable>
        {loading ? (
          <SocialState loading title="Loading friends" />
        ) : error ? (
          <SocialState
            title="Friends unavailable"
            detail="Your friends could not be loaded."
            action={
              <Button
                label="Retry"
                accessibilityLabel="Retry loading friends"
                variant="highlight"
                onPress={() => void load()}
              />
            }
          />
        ) : friends.length === 0 ? (
          <SocialState
            title="Your circle starts here"
            detail="Find people and send a friend request to get started."
            action={
              <Button
                label="Find friends"
                accessibilityLabel="Find friends"
                variant="highlight"
                onPress={() => navigation.navigate("SearchUsers")}
              />
            }
          />
        ) : (
          <View style={{ gap: theme.spacing.sm }}>
            {friends.map((friend) => (
              <UserRow
                key={friend.id}
                user={friend}
                onPress={() =>
                  navigation.navigate("FriendProfile", { friend_id: friend.id })
                }
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
