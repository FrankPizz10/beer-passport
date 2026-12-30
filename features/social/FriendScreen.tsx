import React, { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { FriendsProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useTheme } from "../../theme/ThemeProvider";
import { fetchFriends } from "../../api/legacyRequests";
import type { User } from "../../types/models";
import { useAuthContext } from "../../auth/AuthContext";
import { SocialState, UserRow } from "./SocialPrimitives";
import { SocialArtwork } from "./SocialArtwork";
import { SocialBackButton } from "./SocialBackButton";
import { friendUsers } from "./relationship";
import { PeopleSearch } from "./PeopleSearch";
import { socialBackLabel } from "./navigation";

export default function FriendScreen(props: FriendsProps) {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { profile, retryProfile } = useAuthContext();
  const ownId =
    profile.status === "loaded" &&
    Number.isSafeInteger(profile.profile.id) &&
    profile.profile.id > 0
      ? profile.profile.id
      : undefined;
  const [friends, setFriends] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const request = useRef(0);
  const [term, setTerm] = useState("");
  const backLabel = socialBackLabel(
    props.navigation.getState().routes,
    props.route.key,
  );

  const loadFriends = useCallback(() => {
    const current = ++request.current;
    setFriends([]);
    setLoading(true);
    setError(false);
    if (ownId === undefined) return;
    void fetchFriends()
      .then((rows) => {
        if (request.current === current) setFriends(friendUsers(rows, ownId));
      })
      .catch(() => {
        if (request.current === current) setError(true);
      })
      .finally(() => {
        if (request.current === current) setLoading(false);
      });
  }, [ownId]);

  useFocusEffect(
    useCallback(() => {
      loadFriends();
      return () => {
        request.current++;
      };
    }, [loadFriends]),
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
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
        {ownId === undefined ? (
          profile.status === "loading" || profile.status === "idle" ? (
            <SocialState loading title="Loading your profile" />
          ) : (
            <SocialState
              title="Your profile is unavailable"
              detail="Friends need your confirmed profile."
              action={
                <Button
                  label="Retry"
                  accessibilityLabel="Retry loading your profile"
                  variant="highlight"
                  onPress={retryProfile}
                />
              }
            />
          )
        ) : (
          <>
            <PeopleSearch
              value={term}
              onChange={setTerm}
              ownId={ownId}
              onOpen={(id) =>
                navigation.navigate("FriendProfile", { friend_id: id })
              }
            />
            {!term.trim() &&
              (loading ? (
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
                      onPress={loadFriends}
                    />
                  }
                />
              ) : friends.length === 0 ? (
                <SocialState
                  title="Your circle starts here"
                  detail="Search for people to follow."
                />
              ) : (
                <View style={{ gap: theme.spacing.sm }}>
                  {friends.map((friend) => (
                    <UserRow
                      key={friend.id}
                      user={friend}
                      onPress={() =>
                        navigation.navigate("FriendProfile", {
                          friend_id: friend.id,
                        })
                      }
                    />
                  ))}
                </View>
              ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
