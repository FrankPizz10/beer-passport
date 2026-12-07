import React from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { AllCollectionsProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { useCollections } from "./hooks";

const AllCollectionsScreen = (props: AllCollectionsProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const collections = useCollections();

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
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="bodySmall" color="textSecondary" weight="semibold">
            DISCOVER
          </AppText>
          <AppText variant="display" color="title" accessibilityRole="header">
            Collections
          </AppText>
        </View>

        {collections.isPending ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={{ alignItems: "center", gap: theme.spacing.md }}
          >
            <ActivityIndicator
              accessibilityLabel="Loading collections"
              color={theme.colors.highlight}
            />
            <AppText variant="body" color="textSecondary">
              Gathering collections…
            </AppText>
          </Card>
        ) : collections.isError ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={{ gap: theme.spacing.md }}
          >
            <AppText variant="title" color="title">
              Collections aren’t available right now.
            </AppText>
            <AppText variant="body" color="textSecondary">
              Check your connection and try again.
            </AppText>
            <Button
              label="Try again"
              accessibilityLabel="Retry loading collections"
              variant="highlight"
              onPress={() => void collections.refetch()}
            />
          </Card>
        ) : collections.data.length === 0 ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={{ gap: theme.spacing.md }}
          >
            <AppText variant="title" color="title">
              No collections are available yet.
            </AppText>
            <AppText variant="body" color="textSecondary">
              You can still browse and search the beer catalog.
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
            {collections.data.map((collection) => (
              <Pressable
                key={collection.id}
                accessibilityRole="button"
                accessibilityLabel={"Open " + collection.name + " collection"}
                onPress={() =>
                  navigation.navigate("Collection", {
                    collection_id: collection.id,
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
                  <AppText variant="title" color="title">
                    {collection.name}
                  </AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    {collection.description}
                  </AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    Difficulty {collection.difficulty}
                  </AppText>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default AllCollectionsScreen;
