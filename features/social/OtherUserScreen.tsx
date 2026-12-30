import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { FriendProfileProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { SocialBackButton } from "./SocialBackButton";
import { socialBackLabel } from "./navigation";
import { EarnedBadgeStamp } from "../../components/EarnedBadgeStamp";
import { useTheme } from "../../theme/ThemeProvider";
import { addFriend, removeFriend } from "../../api/legacyRequests";
import { getOtherUserProfile } from "./api";
import { useFriendStatusReader } from "./friendStatusHooks";
import {
  canViewProfileSections,
  resolveFriendRelation,
  initials,
} from "./relationship";
import { useOutgoingRequestState } from "./relationshipHooks";
import { isApiError } from "../../api/errors";
import { useYourBeers } from "../library/useYourBeers";
import { useYourBadges } from "../library/useYourBadges";
import { analytics } from "../../analytics";
import type { User } from "../../types/models";
import { SocialState } from "./SocialPrimitives";
import { SocialArtwork } from "./SocialArtwork";
import { ProfileStats } from "./ProfileStats";
import { BeerArtwork } from "../../components/BeerArtwork";

type Relation =
  "unknown" | "none" | "friend" | "pending" | "forbidden" | "error";
type Section = "tried" | "favorites" | "badges";

export default function OtherUserScreen(props: FriendProfileProps) {
  return <FriendProfile key={props.route.params.friend_id} {...props} />;
}

function FriendProfile(props: FriendProfileProps) {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const id = props.route.params.friend_id;
  const [user, setUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [profileError, setProfileError] = useState<
    "private" | "unavailable" | null
  >(null);
  const [relation, setRelation] = useState<Relation>("unknown");
  const outgoingRequest = useOutgoingRequestState(id);
  const { read: readFriendStatus, confirm: confirmFriendStatus } =
    useFriendStatusReader();
  const profileSectionsAllowed = canViewProfileSections(relation);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>("tried");
  const { triedQuery, likedQuery, triedBeers, likedBeers } = useYourBeers(id, {
    tried: profileSectionsAllowed,
    liked: profileSectionsAllowed,
  });
  const badgesQuery = useYourBadges(id, profileSectionsAllowed);
  const [actionError, setActionError] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getOtherUserProfile(id),
      readFriendStatus(id),
    ]).then(([profileResult, friendResult]) => {
      if (!active) return;
      if (profileResult.status === "fulfilled") {
        setUser(profileResult.value);
      } else {
        setProfileError(
          isApiError(profileResult.reason) &&
            profileResult.reason.kind === "authorization"
            ? "private"
            : "unavailable",
        );
      }
      if (friendResult.status === "rejected") {
        setRelation(
          isApiError(friendResult.reason) &&
            friendResult.reason.kind === "authorization"
            ? "forbidden"
            : "error",
        );
      } else if (friendResult.value === "forbidden") {
        setRelation("forbidden");
      } else if (profileResult.status === "fulfilled") {
        setRelation(
          resolveFriendRelation(
            friendResult.value === "friend",
            profileResult.value.private,
            outgoingRequest.state,
          ),
        );
      } else {
        setRelation("error");
      }
      setProfileLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id, outgoingRequest.state, readFriendStatus, profileAttempt]);

  const changeFriend = async () => {
    setBusy(true);
    setActionError(false);
    try {
      if (relation === "friend" || relation === "pending") {
        await removeFriend(id);
        confirmFriendStatus(id, "none");
        outgoingRequest.setState("none");
        setRelation("none");
      } else {
        const result = await addFriend(id);
        confirmFriendStatus(id, result.pending ? "none" : "friend");
        if (result.pending) outgoingRequest.setState("pending");
        setRelation(result.pending ? "pending" : "friend");
        analytics.log("friend_request_sent");
      }
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };
  const beerRows = section === "tried" ? triedBeers : likedBeers;
  const selectedQuery = section === "tried" ? triedQuery : likedQuery;
  const earnedBadges = badgesQuery.isSuccess
    ? badgesQuery.data.filter((item) => item.earned)
    : undefined;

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
          label={socialBackLabel(
            props.navigation.getState().routes,
            props.route.key,
          )}
          onPress={() => navigation.goBack()}
        />
        {profileLoading ? (
          <SocialState title="Loading profile" loading />
        ) : profileError || !user ? (
          <SocialState
            title={
              profileError === "private"
                ? "Profile private"
                : "Profile unavailable"
            }
            detail={
              profileError === "private"
                ? "You do not have permission to view this profile."
                : "This profile could not be loaded."
            }
            action={
              profileError === "unavailable" ? (
                <Button
                  label="Retry"
                  accessibilityLabel="Retry loading profile"
                  variant="highlight"
                  onPress={() => {
                    setProfileLoading(true);
                    setProfileError(null);
                    setRelation("unknown");
                    setProfileAttempt((n) => n + 1);
                  }}
                />
              ) : (
                <Button
                  label="Back"
                  accessibilityLabel="Go back"
                  variant="ghost"
                  onPress={() => navigation.goBack()}
                />
              )
            }
          />
        ) : (
          <>
            <Card
              color="surface"
              elevation="none"
              radius="lg"
              padding="xl"
              style={{
                borderColor: theme.colors.borderMuted,
                borderWidth: theme.borderWidths.thin,
                gap: theme.spacing.md,
              }}
            >
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: theme.radii.xxl,
                  backgroundColor: theme.colors.surfaceMuted,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText variant="title" color="title">
                  {initials(user.user_name)}
                </AppText>
              </View>
              <AppText
                variant="display"
                color="title"
                accessibilityRole="header"
              >
                {user.user_name}
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                @{user.user_name}
              </AppText>
              {relation === "friend" ? (
                <AppText variant="bodySmall" color="success">
                  Friends
                </AppText>
              ) : relation === "pending" ? (
                <AppText variant="bodySmall" color="textSecondary">
                  Request pending
                </AppText>
              ) : null}
              {relation === "friend" ? (
                <Button
                  label="Following"
                  variant="ghost"
                  accessibilityLabel={`Remove ${user.user_name} as a friend`}
                  onPress={() => void changeFriend()}
                  disabled={busy}
                />
              ) : relation === "pending" ? (
                <Button
                  label="Requested"
                  accessibilityLabel={`Cancel friend request to ${user.user_name}`}
                  variant="ghost"
                  onPress={() => void changeFriend()}
                  disabled={busy}
                />
              ) : relation === "forbidden" ? (
                <AppText variant="bodySmall" color="textSecondary">
                  Access forbidden. You cannot view this profile.
                </AppText>
              ) : relation === "unknown" ? (
                user.private ? (
                  <>
                    <AppText variant="bodySmall" color="textSecondary">
                      The server does not expose outgoing request status.
                      Sending again safely checks or creates the pending
                      request.
                    </AppText>
                    <Button
                      label="Send or check request"
                      accessibilityLabel={`Send or check friend request to ${user.user_name}`}
                      variant="highlight"
                      onPress={() => void changeFriend()}
                      disabled={busy}
                    />
                  </>
                ) : (
                  <ActivityIndicator
                    color={theme.colors.highlight}
                    accessibilityLabel="Checking relationship"
                  />
                )
              ) : relation === "error" ? (
                <>
                  <AppText variant="bodySmall" color="textSecondary">
                    Relationship status unavailable.
                  </AppText>
                  <Button
                    label="Retry status"
                    accessibilityLabel="Retry relationship status"
                    variant="ghost"
                    onPress={() => {
                      setRelation("unknown");
                      void Promise.all([
                        getOtherUserProfile(id),
                        readFriendStatus(id),
                      ])
                        .then(([, status]) => {
                          if (status === "forbidden") {
                            setRelation(status);
                          } else {
                            setRelation(
                              resolveFriendRelation(
                                status === "friend",
                                user.private,
                                outgoingRequest.state,
                              ),
                            );
                          }
                        })
                        .catch(() => setRelation("error"));
                    }}
                  />
                </>
              ) : (
                <Button
                  label="Follow"
                  accessibilityLabel={`Add ${user.user_name} as a friend`}
                  variant="highlight"
                  onPress={() => void changeFriend()}
                  disabled={busy}
                />
              )}
              {actionError && (
                <AppText variant="bodySmall" color="danger">
                  That friend action could not be completed. Try again.
                </AppText>
              )}
            </Card>
            {user.private && !profileSectionsAllowed && (
              <Card
                color="surface"
                elevation="none"
                padding="xl"
                style={{ alignItems: "center", gap: theme.spacing.md }}
              >
                <SocialArtwork name="lock" size={48} />
                <AppText variant="title" color="title">
                  Private account
                </AppText>
                <AppText color="textSecondary">
                  Only approved followers can view this passport.
                </AppText>
              </Card>
            )}
            {profileSectionsAllowed && (
              <>
                <ProfileStats
                  tried={triedQuery.isSuccess ? triedBeers?.length : undefined}
                  likes={likedQuery.isSuccess ? likedBeers?.length : undefined}
                  badges={earnedBadges?.length}
                />
                <View
                  accessibilityRole="tablist"
                  accessibilityLabel="Public profile sections"
                  style={{ flexDirection: "row", gap: theme.spacing.sm }}
                >
                  {(
                    [
                      ["tried", "Tried"],
                      ["favorites", "Favorites"],
                      ["badges", "Badges"],
                    ] as const
                  ).map(([key, label]) => (
                    <Pressable
                      key={key}
                      accessibilityRole="tab"
                      accessibilityLabel={`${label} section`}
                      accessibilityState={{ selected: section === key }}
                      onPress={() => setSection(key)}
                      style={{
                        flex: 1,
                        minHeight: 48,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: theme.radii.md,
                        backgroundColor:
                          section === key
                            ? theme.colors.highlight
                            : theme.colors.surfaceMuted,
                      }}
                    >
                      <AppText
                        variant="bodySmall"
                        weight="semibold"
                        color={
                          section === key ? "highlightText" : "textPrimary"
                        }
                      >
                        {label}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                {section === "badges" ? (
                  badgesQuery.isPending ? (
                    <SocialState title="Loading badges" loading />
                  ) : badgesQuery.isError ? (
                    <SocialState
                      title={
                        isApiError(badgesQuery.error) &&
                        badgesQuery.error.kind === "authorization"
                          ? "Badges private"
                          : "Badges unavailable"
                      }
                      detail="Earned badges could not be shown."
                      action={
                        <Button
                          label="Retry"
                          accessibilityLabel="Retry loading badges"
                          variant="highlight"
                          onPress={() => void badgesQuery.refetch()}
                        />
                      }
                    />
                  ) : earnedBadges?.length ? (
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        gap: theme.spacing.sm,
                      }}
                    >
                      {earnedBadges.map((badge) => (
                        <EarnedBadgeStamp
                          key={badge.id}
                          name={badge.collection.name}
                          onPress={() =>
                            navigation.navigate("Collection", {
                              collection_id: badge.collection.id,
                            })
                          }
                        />
                      ))}
                    </View>
                  ) : (
                    <SocialState
                      title="No earned badges yet"
                      detail="Earned collection badges will appear here."
                    />
                  )
                ) : selectedQuery.isPending ? (
                  <SocialState
                    title={
                      section === "tried"
                        ? "Loading tried beers"
                        : "Loading favorites"
                    }
                    loading
                  />
                ) : selectedQuery.isError ? (
                  <SocialState
                    title={
                      isApiError(selectedQuery.error) &&
                      selectedQuery.error.kind === "authorization"
                        ? "Passport private"
                        : section === "tried"
                          ? "Tried beers unavailable"
                          : "Favorites unavailable"
                    }
                    detail="This section could not be loaded."
                    action={
                      <Button
                        label="Retry"
                        accessibilityLabel="Retry loading profile section"
                        variant="highlight"
                        onPress={() => void selectedQuery.refetch()}
                      />
                    }
                  />
                ) : beerRows?.length ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    {beerRows.map((beer) => (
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
                          radius="md"
                          padding="md"
                          style={{
                            borderColor: theme.colors.borderMuted,
                            borderWidth: theme.borderWidths.thin,
                          }}
                        >
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: theme.spacing.md,
                            }}
                          >
                            <BeerArtwork size={56} />
                            <AppText weight="semibold">{beer.name}</AppText>
                          </View>
                        </Card>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <SocialState
                    title={
                      section === "tried"
                        ? "No tried beers yet"
                        : "No favorites yet"
                    }
                    detail="There is nothing in this section yet."
                  />
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
