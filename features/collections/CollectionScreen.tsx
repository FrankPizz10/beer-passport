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

const CollectionScreen = (props: CollectionProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const collectionId = props.route.params.collection_id;
  const collection = useCollection(collectionId);
  const beers = useCollectionBeers(collectionId);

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
                      navigation.navigate("Beer", { beer_id: beer.id })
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
