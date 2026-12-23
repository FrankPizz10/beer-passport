import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { CollectionProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { useTheme } from "../../theme/ThemeProvider";
import { useYourBeers } from "../library/useYourBeers";
import { useYourBadges } from "../library/useYourBadges";
import { useCollection, useCollectionBeers } from "./hooks";

const CollectionScreen = (props: CollectionProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const collectionId = props.route.params.collection_id;
  const collection = useCollection(collectionId);
  const beers = useCollectionBeers(collectionId);
  const badges = useYourBadges();
  const { profile } = useAuthContext();
  const profileId =
    profile.status === "loaded" ? profile.profile.id : undefined;
  const { triedQuery, triedBeers } = useYourBeers(profileId, { liked: false });
  const triedIds = new Set(triedBeers?.map((beer) => beer.id) ?? []);
  const collectionProgress = badges.data?.find(
    (badge) => badge.collection.id === collectionId,
  );
  const progressRatio = collectionProgress
    ? Math.min(1, Math.max(0, collectionProgress.progress))
    : 0;
  const progressPercent = Math.round(progressRatio * 100);

  const routeIndex = props.navigation
    .getState()
    .routes.findIndex(({ key }) => key === props.route.key);
  const previous = props.navigation.getState().routes[routeIndex - 1];
  const previousScreen = previous?.name;
  const backLabel =
    previousScreen === "AllCollections"
      ? "Back to collections"
      : previousScreen === "YourBeers"
        ? "Back to Passport"
        : previousScreen === "SearchBeers"
          ? "Back to Discover"
          : previousScreen === "Collection"
            ? "Back to collection"
            : previousScreen === "FriendProfile"
              ? "Back to profile"
              : "Back to Home";

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <View style={styles.navigation}>
        <ContextualBackButton
          label={backLabel}
          onPress={() => {
            if (props.navigation.canGoBack()) props.navigation.goBack();
            else navigation.navigate("HomeTab");
          }}
        />
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {collection.isPending && !collection.isPaused ? (
          <StateCard
            title="Loading collection…"
            loading
            color={theme.colors.highlight}
          />
        ) : collection.isError || (collection.isPaused && !collection.data) ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={styles.stateCard}
          >
            <AppText variant="title" color="title">
              {collection.isPaused
                ? "This collection is waiting for a connection."
                : "This collection couldn’t be loaded."}
            </AppText>
            <AppText variant="body" color="textSecondary">
              Check your connection and try again.
            </AppText>
            <Button
              label="Try again"
              accessibilityLabel="Retry loading this collection"
              variant="highlight"
              onPress={() => void collection.refetch()}
            />
          </Card>
        ) : collection.data ? (
          <>
            <View style={styles.heading}>
              <AppText
                variant="display"
                color="title"
                accessibilityRole="header"
                style={{ fontFamily: theme.fontFamilies.display }}
              >
                {collection.data.name}
              </AppText>
              <AppText variant="body" color="textSecondary">
                {collection.data.description}
              </AppText>
              {collection.data.difficulty != null && (
                <AppText variant="bodySmall" color="textSecondary">
                  Difficulty {collection.data.difficulty}
                </AppText>
              )}
            </View>

            {badges.isPending && !badges.isPaused ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={styles.progressCard}
              >
                <ActivityIndicator color={theme.colors.highlight} />
                <AppText variant="bodySmall" color="textSecondary">
                  Checking your collection progress…
                </AppText>
              </Card>
            ) : badges.isError || (badges.isPaused && !badges.data) ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={styles.progressError}
              >
                <AppText variant="body" color="textSecondary">
                  {badges.isPaused
                    ? "Your progress is waiting for a connection. The beer list is still available."
                    : "Your progress and badge status couldn’t be loaded. The beer list is still available."}
                </AppText>
                <Button
                  label="Retry"
                  accessibilityLabel="Retry loading collection progress"
                  variant="highlight"
                  onPress={() => void badges.refetch()}
                />
              </Card>
            ) : (
              <Card
                color={
                  collectionProgress?.earned ? "surfaceInverse" : "surface"
                }
                elevation="none"
                radius="xl"
                padding="lg"
                style={[
                  styles.progressCard,
                  !collectionProgress?.earned && {
                    borderColor: theme.colors.borderMuted,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <Ionicons
                  name={
                    collectionProgress?.earned ? "ribbon" : "albums-outline"
                  }
                  size={25}
                  color={theme.colors.accentEarnedLine}
                  accessible={false}
                />
                <View style={styles.progressCopy}>
                  <AppText
                    variant="bodySmall"
                    color={
                      collectionProgress?.earned
                        ? "textInverse"
                        : "textSecondary"
                    }
                    weight="semibold"
                  >
                    Your progress
                  </AppText>
                  <AppText
                    variant="title"
                    color={collectionProgress?.earned ? "textInverse" : "title"}
                  >
                    {collectionProgress?.earned
                      ? "Collection complete"
                      : collectionProgress
                        ? "In progress"
                        : "Not started"}
                  </AppText>
                  <AppText
                    variant="bodySmall"
                    color={
                      collectionProgress?.earned
                        ? "textInverse"
                        : "textSecondary"
                    }
                  >
                    {collectionProgress?.earned
                      ? "Badge earned"
                      : progressPercent > 0
                        ? `${progressPercent}% complete`
                        : collectionProgress
                          ? "0% complete"
                          : "No progress yet"}
                  </AppText>
                  {!collectionProgress?.earned && (
                    <View
                      accessibilityRole="progressbar"
                      accessibilityLabel={`Collection progress ${progressPercent}%`}
                      accessibilityValue={{
                        min: 0,
                        max: 100,
                        now: progressPercent,
                      }}
                      style={[
                        styles.track,
                        {
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.borderMuted,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.fill,
                          {
                            backgroundColor: theme.colors.accentEarnedLine,
                            width: `${progressRatio * 100}%`,
                          },
                        ]}
                      />
                    </View>
                  )}
                </View>
              </Card>
            )}

            {beers.isPending && !beers.isPaused && !beers.isError ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.stateCard}
              >
                <ActivityIndicator
                  accessibilityLabel="Loading collection beers"
                  color={theme.colors.highlight}
                />
                <AppText variant="body" color="textSecondary">
                  Loading beers…
                </AppText>
              </Card>
            ) : beers.isError || (beers.isPaused && !beers.data) ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.stateCard}
              >
                <AppText variant="title" color="title">
                  {beers.isPaused
                    ? "The beers in this collection are waiting for a connection."
                    : "The beers in this collection couldn’t be loaded."}
                </AppText>
                <AppText variant="body" color="textSecondary">
                  The collection details are still available. Try loading its
                  beers again.
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry loading beers in this collection"
                  variant="highlight"
                  onPress={() => void beers.refetch()}
                />
              </Card>
            ) : beers.data?.length === 0 ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.stateCard}
              >
                <AppText variant="title" color="title">
                  No beers are listed here yet.
                </AppText>
                <AppText variant="body" color="textSecondary">
                  Browse the catalog while this collection is empty.
                </AppText>
                <Button
                  label="Discover beers"
                  accessibilityLabel="Discover beers"
                  variant="highlight"
                  onPress={() =>
                    navigation.navigate("DiscoverTab", {
                      screen: "SearchBeers",
                      pop: true,
                    })
                  }
                />
              </Card>
            ) : (
              <View style={styles.beerList}>
                {beers.data?.map(({ beer_id: beerId, beer }) => (
                  <CollectionBeerRow
                    key={beerId}
                    beerId={beerId}
                    name={beer?.name ?? "Beer details unavailable"}
                    tried={
                      triedQuery.isSuccess &&
                      beer !== null &&
                      triedIds.has(beerId)
                    }
                    onPress={() =>
                      navigation.navigate("Beer", {
                        beer_id: beerId,
                        collection_id: collectionId,
                      })
                    }
                  />
                ))}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

function CollectionBeerRow({
  beerId,
  name,
  tried,
  onPress,
}: {
  beerId: number;
  name: string;
  tried: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const unavailable = name === "Beer details unavailable";
  return (
    <Pressable
      accessibilityRole={unavailable ? undefined : "button"}
      accessibilityLabel={
        unavailable
          ? `Beer ${beerId} details unavailable`
          : tried
            ? `View ${name}, tried`
            : `View ${name}`
      }
      accessibilityState={unavailable ? { disabled: true } : undefined}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.beerRow,
        { borderBottomColor: colors.divider, opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <View
        style={[styles.beerArtwork, { backgroundColor: colors.surfaceMuted }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <MaterialCommunityIcons
          name="glass-pint-outline"
          size={31}
          color={colors.accentEarnedLine}
        />
      </View>
      <View style={styles.beerCopy}>
        <AppText variant="body" color="title" weight="bold">
          {name}
        </AppText>
        <AppText variant="bodySmall" color="textSecondary">
          {unavailable
            ? "This catalog entry can’t be opened right now."
            : "Beer"}
        </AppText>
      </View>
      {tried ? (
        <View style={styles.triedLabel}>
          <Ionicons
            name="checkmark-circle"
            size={18}
            color={colors.accentEarnedLine}
            accessible={false}
          />
          <AppText variant="bodySmall" color="textSecondary" weight="semibold">
            Tried
          </AppText>
        </View>
      ) : (
        !unavailable && (
          <Ionicons
            name="chevron-forward"
            size={19}
            color={colors.textSecondary}
            accessible={false}
          />
        )
      )}
    </Pressable>
  );
}

export default CollectionScreen;

function StateCard({
  title,
  loading,
  color,
}: {
  title: string;
  loading: boolean;
  color: string;
}) {
  return (
    <Card
      color="surface"
      elevation="none"
      radius="lg"
      padding="xxl"
      style={styles.stateCard}
    >
      {loading && (
        <ActivityIndicator accessibilityLabel={title} color={color} />
      )}
      <AppText variant="body" color="textSecondary">
        {title}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  navigation: { paddingHorizontal: 20 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 36, gap: 20 },
  heading: { gap: 8 },
  stateCard: { alignItems: "flex-start", gap: 12 },
  progressCard: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  progressError: { gap: 12 },
  progressCopy: { flex: 1, gap: 5 },
  track: {
    height: 8,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginTop: 3,
  },
  fill: { height: "100%", borderRadius: 5 },
  beerList: { gap: 2 },
  beerRow: {
    minHeight: 82,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  beerArtwork: {
    width: 50,
    height: 58,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  beerCopy: { flex: 1, gap: 1 },
  triedLabel: { flexDirection: "row", alignItems: "center", gap: 4 },
});
