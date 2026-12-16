import React from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { CollectionProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { useCollection, useCollectionBeers } from "./hooks";
import { useYourBadges } from "../library/useYourBadges";

const CollectionScreen = (props: CollectionProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const collectionId = props.route.params.collection_id;
  const collection = useCollection(collectionId);
  const beers = useCollectionBeers(collectionId);
  const badges = useYourBadges();
  const collectionProgress = badges.data?.find(
    (badge) => badge.collection.id === collectionId,
  );
  const progressPercent = collectionProgress
    ? Math.round(Math.min(1, Math.max(0, collectionProgress.progress)) * 100)
    : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.xl,
          paddingBottom: theme.spacing.xxxxl,
          gap: theme.spacing.lg,
        }}
        showsVerticalScrollIndicator={false}
      >
        {collection.isPending ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={{ alignItems: "center", gap: theme.spacing.md }}
          >
            <ActivityIndicator
              accessibilityLabel="Loading collection"
              color={theme.colors.highlight}
            />
            <AppText variant="body" color="textSecondary">
              Loading collection…
            </AppText>
          </Card>
        ) : collection.isError ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={{ gap: theme.spacing.md }}
          >
            <AppText variant="title" color="title">
              This collection couldn’t be loaded.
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
            <View style={{ gap: theme.spacing.sm }}>
              <AppText
                variant="bodySmall"
                color="textSecondary"
                weight="semibold"
              >
                COLLECTION
              </AppText>
              <AppText
                variant="display"
                color="title"
                accessibilityRole="header"
              >
                {collection.data.name}
              </AppText>
              <AppText variant="body" color="textSecondary">
                {collection.data.description}
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                Difficulty {collection.data.difficulty}
              </AppText>
            </View>

            {badges.isPending ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={{
                  alignItems: "center",
                  flexDirection: "row",
                  gap: theme.spacing.md,
                }}
              >
                <ActivityIndicator color={theme.colors.highlight} />
                <AppText variant="bodySmall" color="textSecondary">
                  Loading your collection progress…
                </AppText>
              </Card>
            ) : badges.isError ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={{ gap: theme.spacing.md }}
              >
                <AppText variant="body" color="textSecondary">
                  Your progress and badge status couldn’t be loaded. The beer
                  list is still available.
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
                  collectionProgress?.earned ? "surfaceInverse" : "surfaceMuted"
                }
                elevation="none"
                radius="lg"
                padding="lg"
                style={{ gap: theme.spacing.sm }}
              >
                <AppText
                  variant="bodySmall"
                  color={
                    collectionProgress?.earned ? "textInverse" : "textSecondary"
                  }
                  weight="semibold"
                >
                  YOUR PROGRESS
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
                    collectionProgress?.earned ? "textInverse" : "textSecondary"
                  }
                >
                  {progressPercent}% complete
                </AppText>
                <View
                  accessibilityLabel={
                    "Collection progress " + progressPercent + "%"
                  }
                  style={{
                    backgroundColor: collectionProgress?.earned
                      ? theme.colors.textInverse
                      : theme.colors.borderMuted,
                    borderRadius: 5,
                    height: 8,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      backgroundColor: collectionProgress?.earned
                        ? theme.colors.accentEarned
                        : theme.colors.highlight,
                      height: "100%",
                      width: progressPercent + "%",
                    }}
                  />
                </View>
                {collectionProgress?.earned && (
                  <AppText variant="body" color="textInverse" weight="semibold">
                    ✓ Badge earned
                  </AppText>
                )}
              </Card>
            )}

            {beers.isPending ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={{ alignItems: "center", gap: theme.spacing.md }}
              >
                <ActivityIndicator
                  accessibilityLabel="Loading collection beers"
                  color={theme.colors.highlight}
                />
                <AppText variant="body" color="textSecondary">
                  Loading beers…
                </AppText>
              </Card>
            ) : beers.isError ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={{ gap: theme.spacing.md }}
              >
                <AppText variant="title" color="title">
                  The beers in this collection couldn’t be loaded.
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
            ) : beers.data.length === 0 ? (
              <Card
                color="surface"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={{ gap: theme.spacing.md }}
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
                  onPress={() => navigation.navigate("SearchBeers")}
                />
              </Card>
            ) : (
              <View style={{ gap: theme.spacing.md }}>
                {beers.data.map((beer) => (
                  <Pressable
                    key={beer.id}
                    accessibilityRole="button"
                    accessibilityLabel={"View " + beer.name}
                    onPress={() =>
                      navigation.navigate("Beer", {
                        beer_id: beer.id,
                        collection_id: collectionId,
                      })
                    }
                  >
                    <Card
                      color="surface"
                      elevation="none"
                      radius="lg"
                      padding="xl"
                      style={{
                        borderColor: theme.colors.borderMuted,
                        borderWidth: theme.borderWidths.thin,
                        gap: theme.spacing.xs,
                      }}
                    >
                      <AppText variant="body" color="title" weight="semibold">
                        {beer.name}
                      </AppText>
                      <AppText variant="bodySmall" color="textSecondary">
                        {beer.brewery?.name ?? beer.style?.style_name ?? "Beer"}
                      </AppText>
                    </Card>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

export default CollectionScreen;
