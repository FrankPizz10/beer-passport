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
import { Ionicons } from "@expo/vector-icons";
import type { AllCollectionsProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { useTheme } from "../../theme/ThemeProvider";
import { useYourBadges } from "../library/useYourBadges";
import { useCollections } from "./hooks";

const AllCollectionsScreen = (props: AllCollectionsProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const collections = useCollections();
  const badges = useYourBadges();
  const routeIndex = props.navigation
    .getState()
    .routes.findIndex(({ key }) => key === props.route.key);
  const previous = props.navigation.getState().routes[routeIndex - 1];
  const previousScreen = previous?.name;
  const backLabel =
    previousScreen === "SearchBeers"
      ? "Back to Discover"
      : previousScreen === "YourBeers"
        ? "Back to Passport"
        : previousScreen === "Collection"
          ? "Back to collection"
          : "Back to Home";
  const badgeByCollectionId = new Map(
    (badges.data ?? []).map((badge) => [badge.collection.id, badge]),
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <View style={{ paddingHorizontal: theme.spacing.xl }}>
        <ContextualBackButton
          label={backLabel}
          onPress={() => {
            if (props.navigation.canGoBack()) props.navigation.goBack();
            else navigation.navigate("HomeTab");
          }}
        />
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: theme.spacing.xl,
            paddingBottom: theme.spacing.xxxxl,
            gap: theme.spacing.lg,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <AppText
          variant="display"
          color="title"
          accessibilityRole="header"
          style={{ fontFamily: theme.fontFamilies.display }}
        >
          Collections
        </AppText>

        {collections.isPending && !collections.isPaused ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={styles.stateCard}
          >
            <ActivityIndicator
              accessibilityLabel="Loading collections"
              color={theme.colors.highlight}
            />
            <AppText variant="body" color="textSecondary">
              Gathering collections…
            </AppText>
          </Card>
        ) : collections.isError ||
          (collections.isPaused && !collections.data) ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={styles.stateCard}
          >
            <AppText variant="title" color="title">
              {collections.isPaused
                ? "Collections are waiting for a connection."
                : "Collections aren’t available right now."}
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
        ) : collections.data?.length === 0 ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={styles.stateCard}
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
              onPress={() =>
                navigation.navigate("DiscoverTab", {
                  screen: "SearchBeers",
                  pop: true,
                })
              }
            />
          </Card>
        ) : (
          <>
            {(badges.isError || (badges.isPaused && !badges.data)) && (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={styles.stateCard}
              >
                <AppText variant="bodySmall" color="textSecondary">
                  {badges.isPaused
                    ? "Progress is waiting for a connection. Collection status may not be shown."
                    : "Progress is temporarily unavailable. Collection status may not be shown."}
                </AppText>
                <Button
                  label="Retry progress"
                  accessibilityLabel="Retry loading collection progress"
                  variant="ghost"
                  onPress={() => void badges.refetch()}
                />
              </Card>
            )}
            <View style={{ gap: theme.spacing.md }}>
              {collections.data?.map((collection) => {
                const progress = badgeByCollectionId.get(collection.id);
                const status =
                  badges.isPending && !badges.isPaused
                    ? "Checking your progress…"
                    : badges.isError || (badges.isPaused && !badges.data)
                      ? "Progress unavailable"
                      : progress?.earned
                        ? "Complete"
                        : progress
                          ? `In progress · ${Math.round(
                              Math.min(1, Math.max(0, progress.progress)) * 100,
                            )}%`
                          : "Not started";
                return (
                  <Pressable
                    key={collection.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${collection.name} collection, ${status}`}
                    onPress={() =>
                      navigation.navigate("Collection", {
                        collection_id: collection.id,
                      })
                    }
                    style={({ pressed }) => [
                      styles.collectionPressable,
                      { opacity: pressed ? 0.78 : 1 },
                    ]}
                  >
                    <Card
                      color="surface"
                      elevation="none"
                      radius="lg"
                      padding="lg"
                      style={[
                        styles.collectionCard,
                        { borderColor: theme.colors.borderMuted },
                      ]}
                    >
                      <View
                        style={[
                          styles.stamp,
                          { borderColor: theme.colors.accentEarnedLine },
                        ]}
                        accessible={false}
                      >
                        <Ionicons
                          name={progress?.earned ? "ribbon" : "ribbon-outline"}
                          size={25}
                          color={theme.colors.accentEarnedLine}
                          accessible={false}
                        />
                      </View>
                      <View style={styles.copy}>
                        <AppText
                          variant="title"
                          color="title"
                          style={{ fontFamily: theme.fontFamilies.display }}
                        >
                          {collection.name}
                        </AppText>
                        <AppText variant="bodySmall" color="textSecondary">
                          {collection.description}
                        </AppText>
                        <View style={styles.metadata}>
                          {collection.difficulty != null && (
                            <AppText variant="bodySmall" color="textSecondary">
                              Difficulty {collection.difficulty}
                            </AppText>
                          )}
                          <AppText
                            variant="bodySmall"
                            color={progress?.earned ? "title" : "textSecondary"}
                            weight="semibold"
                          >
                            {status}
                          </AppText>
                        </View>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={19}
                        color={theme.colors.textSecondary}
                        accessible={false}
                      />
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default AllCollectionsScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { paddingTop: 8 },
  stateCard: { gap: 12 },
  collectionPressable: { borderRadius: 12 },
  collectionCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  stamp: {
    width: 48,
    height: 54,
    borderRadius: 9,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 4 },
  metadata: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
