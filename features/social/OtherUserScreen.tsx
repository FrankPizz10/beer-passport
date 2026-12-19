import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { FriendProfileProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { EarnedBadgeStamp } from "../../components/EarnedBadgeStamp";
import { useTheme } from "../../theme/ThemeProvider";
import {
  addFriend,
  fetchUserById,
  removeFriend,
} from "../../api/legacyRequests";
import { getFriendStatus } from "./api";
import { canViewProfileSections } from "./relationship";
import { isApiError } from "../../api/errors";
import { useYourBeers } from "../library/useYourBeers";
import { useYourBadges } from "../library/useYourBadges";
import { analytics } from "../../analytics";
import type { User } from "../../types/models";
import { SocialState } from "./SocialPrimitives";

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
  const [profileError, setProfileError] = useState<
    "private" | "unavailable" | null
  >(null);
  const [relation, setRelation] = useState<Relation>("unknown");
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
    void fetchUserById(id)
      .then((value) => {
        if (active) setUser(value);
      })
      .catch((error) => {
        if (active)
          setProfileError(
            isApiError(error) && error.kind === "authorization"
              ? "private"
              : "unavailable",
          );
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    // Relationship status retains the server's existing /api/friends/:user2 contract.
    void getFriendStatus(id)
      .then((value) => {
        if (active) setRelation(value);
      })
      .catch((error) => {
        if (active)
          setRelation(
            isApiError(error) && error.kind === "authorization"
              ? "forbidden"
              : "error",
          );
      });
    return () => {
      active = false;
    };
  }, [id]);

  const changeFriend = async () => {
    setBusy(true);
    setActionError(false);
    try {
      if (relation === "friend") {
        await removeFriend(id);
        setRelation("none");
      } else {
        const result = await addFriend(id);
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
        <ContextualBackButton
          label="Back"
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
              <Button
                label="Back to friends"
                accessibilityLabel="Back to friends"
                variant="ghost"
                onPress={() => navigation.goBack()}
              />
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
              <AppText
                variant="display"
                color="title"
                accessibilityRole="header"
              >
                {user.user_name}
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
                  label="Remove friend"
                  variant="ghost"
                  accessibilityLabel={`Remove ${user.user_name} as a friend`}
                  onPress={() => void changeFriend()}
                  disabled={busy}
                />
              ) : relation === "pending" ? (
                <Button
                  label="Request pending"
                  accessibilityLabel="Friend request pending"
                  variant="ghost"
                  onPress={() => undefined}
                  disabled
                />
              ) : relation === "forbidden" ? (
                <AppText variant="bodySmall" color="textSecondary">
                  Access forbidden. You cannot view this profile.
                </AppText>
              ) : relation === "unknown" ? (
                <ActivityIndicator
                  color={theme.colors.highlight}
                  accessibilityLabel="Checking relationship"
                />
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
                      void getFriendStatus(id)
                        .then(setRelation)
                        .catch(() => setRelation("error"));
                    }}
                  />
                </>
              ) : (
                <Button
                  label="Add friend"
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
            {profileSectionsAllowed && (
              <>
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
                          <AppText weight="semibold">{beer.name}</AppText>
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
