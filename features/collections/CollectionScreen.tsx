import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { CollectionProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { BeerArtwork } from "../../components/BeerArtwork";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { canonicalUrlFor } from "../../deepLinks/routes";
import { analytics } from "../../analytics";
import { useTheme } from "../../theme/ThemeProvider";
import { BeerDetailArtwork } from "../catalog/BeerDetailArtwork";
import { useYourBadges } from "../library/useYourBadges";
import { CollectionArtwork } from "./CollectionArtwork";
import { CollectionProgress } from "./CollectionProgress";
import { useCollection, useCollectionBeers } from "./hooks";
import { collectionCounts, collectionStatus } from "./presentation";
import { useCollectionTried } from "./useCollectionTried";
import { useCollectionLabels } from "./useCollectionLabels";

const CollectionScreen = (props: CollectionProps) => {
  const theme = useTheme();
  const { navigation, route } = props;
  const id = route.params.collection_id;
  const routes = navigation.getState().routes;
  const previous =
    routes[routes.findIndex(({ key }) => key === route.key) - 1]?.name;
  const backLabel =
    previous === "AllCollections"
      ? "Back to collections"
      : previous === "SearchBeers"
        ? "Back to Discover"
        : previous === "YourBeers"
          ? "Back to Passport"
          : "Back";
  const collection = useCollection(id);
  const beers = useCollectionBeers(id);
  const badges = useYourBadges();
  const tried = useCollectionTried();
  const labels = useCollectionLabels(
    (beers.data ?? []).flatMap(({ beer }) => (beer ? [beer] : [])),
  );
  const badge = badges.data?.find(({ collection: item }) => item.id === id);
  const status = collectionStatus(
    badge,
    badges.isSuccess && !badges.isPaused && !badges.isError,
  );
  const count = collectionCounts(beers.data, tried.ids);
  const share = async () => {
    if (!collection.data) return;
    try {
      await Share.share({
        title: "Share collection",
        message: `${collection.data.name}\n${canonicalUrlFor({ screen: "Collection", params: { collection_id: id }, key: String(id) })}`,
      });
      analytics.log("share_opened", { target: "collection" });
    } catch {
      // The native share sheet may be dismissed or unavailable.
    }
  };

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
    >
      <View style={[styles.header, { paddingHorizontal: theme.spacing.xl }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          style={styles.iconButton}
          onPress={() => {
            if (navigation.canGoBack()) navigation.goBack();
            else navigation.navigate("HomeTab");
          }}
        >
          <BeerDetailArtwork name="back" size={30} />
        </Pressable>
        {collection.data && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share collection"
            style={styles.iconButton}
            onPress={() => void share()}
          >
            <BeerDetailArtwork name="share" size={30} />
          </Pressable>
        )}
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: theme.spacing.xl,
            paddingBottom: theme.spacing.xxxxl,
            gap: theme.spacing.xxl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {collection.isPending && !collection.isPaused && !collection.data ? (
          <ActivityIndicator
            accessibilityLabel="Loading collection"
            color={theme.colors.highlight}
          />
        ) : !collection.data ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={styles.state}
          >
            <AppText variant="title" color="title">
              {collection.isPaused
                ? "This collection is waiting for a connection."
                : "This collection couldn’t be loaded."}
            </AppText>
            <Button
              label="Try again"
              accessibilityLabel="Retry loading this collection"
              variant="highlight"
              onPress={() => void collection.refetch()}
            />
          </Card>
        ) : (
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
              {collection.data.description ? (
                <AppText variant="body" color="textSecondary">
                  {collection.data.description}
                </AppText>
              ) : null}
            </View>
            {status.kind === "unknown" ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={styles.state}
              >
                {badges.isPending && !badges.isPaused ? (
                  <ActivityIndicator
                    accessibilityLabel="Checking collection progress"
                    color={theme.colors.highlight}
                  />
                ) : (
                  <>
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
                  </>
                )}
              </Card>
            ) : (
              <Card
                color="surface"
                elevation="none"
                radius="xl"
                padding="lg"
                style={styles.state}
              >
                {status.kind === "completed" ? (
                  <View style={styles.earned}>
                    <CollectionArtwork name="stamp" size={68} />
                    <View style={styles.copy}>
                      <AppText variant="title" color="title">
                        Stamp earned
                      </AppText>
                      <AppText
                        variant="bodySmall"
                        color="accentEarnedLine"
                        weight="semibold"
                      >
                        Your earned stamp is kept when tried activity changes.
                      </AppText>
                    </View>
                  </View>
                ) : (
                  <>
                    <AppText variant="title" color="title">
                      {status.kind === "inProgress"
                        ? "Your progress"
                        : "Not started"}
                    </AppText>
                    <CollectionProgress
                      percent={
                        status.kind === "inProgress" ? status.percent : 0
                      }
                      count={count}
                    />
                    {count?.tried !== undefined && (
                      <AppText variant="bodySmall" color="textSecondary">
                        {count.total - count.tried} remaining
                      </AppText>
                    )}
                  </>
                )}
                {status.kind === "completed" && count && (
                  <AppText variant="bodySmall" color="textSecondary">
                    {count.tried === undefined
                      ? `${count.total} beers in the current collection`
                      : `Current activity · ${count.tried} of ${count.total} beers tried`}
                  </AppText>
                )}
                {status.kind === "completed" && count?.tried !== undefined && (
                  <AppText variant="bodySmall" color="textSecondary">
                    {count.total - count.tried} left to try
                  </AppText>
                )}
              </Card>
            )}
            {beers.isPending && !beers.isPaused && !beers.data ? (
              <ActivityIndicator
                accessibilityLabel="Loading collection beers"
                color={theme.colors.highlight}
              />
            ) : !beers.data ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.state}
              >
                <AppText variant="title" color="title">
                  {beers.isPaused
                    ? "The beers in this collection are waiting for a connection."
                    : "The beers in this collection couldn’t be loaded."}
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry loading beers in this collection"
                  variant="highlight"
                  onPress={() => void beers.refetch()}
                />
              </Card>
            ) : beers.data.length === 0 ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.state}
              >
                <AppText variant="title" color="title">
                  No beers are listed here yet.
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
              <View style={styles.list}>
                <AppText
                  variant="title"
                  color="title"
                  accessibilityRole="header"
                  style={{ fontFamily: theme.fontFamilies.display }}
                >
                  Beers
                </AppText>
                {tried.unavailable && (
                  <Card
                    color="surfaceMuted"
                    elevation="none"
                    radius="lg"
                    padding="lg"
                    style={styles.state}
                  >
                    <AppText variant="bodySmall" color="textSecondary">
                      Tried status is unavailable. The beer list is still
                      available.
                    </AppText>
                    <Button
                      label="Retry"
                      accessibilityLabel="Retry loading tried status"
                      variant="ghost"
                      onPress={() => void tried.retry()}
                    />
                  </Card>
                )}
                {beers.data.map(({ beer_id: beerId, beer }) => (
                  <CollectionBeerRow
                    key={beerId}
                    beerId={beerId}
                    name={beer?.name}
                    subtitle={labels.get(beerId)}
                    tried={tried.ids ? tried.ids.has(beerId) : undefined}
                    onPress={() =>
                      navigation.navigate("Beer", {
                        beer_id: beerId,
                        collection_id: id,
                      })
                    }
                  />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

function CollectionBeerRow({
  beerId,
  name,
  subtitle,
  tried,
  onPress,
}: {
  beerId: number;
  name?: string;
  subtitle?: string;
  tried: boolean | undefined;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const unavailable = !name;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unavailable
          ? `Beer ${beerId} details unavailable`
          : `View ${name}${tried ? ", tried" : ""}`
      }
      accessibilityState={unavailable ? { disabled: true } : undefined}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.divider, opacity: pressed ? 0.76 : 1 },
      ]}
    >
      <BeerArtwork size={56} />
      <View style={styles.copy}>
        <AppText variant="body" color="title" weight="semibold">
          {name ?? "Beer details unavailable"}
        </AppText>
        {subtitle ? (
          <AppText variant="bodySmall" color="textSecondary">
            {subtitle}
          </AppText>
        ) : null}
        {unavailable && (
          <AppText variant="bodySmall" color="textSecondary">
            This catalog entry can’t be opened right now.
          </AppText>
        )}
      </View>
      {tried === true && !unavailable ? (
        <BeerDetailArtwork name="tried" size={28} />
      ) : tried === false && !unavailable ? (
        <Ionicons
          name="ellipse-outline"
          size={25}
          color={colors.textSecondary}
          accessible={false}
        />
      ) : null}
    </Pressable>
  );
}

export default CollectionScreen;

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingTop: 8 },
  heading: { gap: 8 },
  state: { gap: 12 },
  earned: { flexDirection: "row", alignItems: "center", gap: 12 },
  list: { gap: 8 },
  row: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  copy: { flex: 1, gap: 5 },
});
