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
import { useTheme } from "../../theme/ThemeProvider";
import { BeerDetailArtwork } from "../catalog/BeerDetailArtwork";
import { DiscoverArtwork } from "../search/DiscoverArtwork";
import { useYourBadges } from "../library/useYourBadges";
import { CollectionArtwork } from "./CollectionArtwork";
import { CollectionProgress } from "./CollectionProgress";
import { useCollectionMemberships, useCollections } from "./hooks";
import {
  collectionCounts,
  collectionStatus,
  type CollectionStatus,
} from "./presentation";
import { useCollectionTried } from "./useCollectionTried";

const sections = [
  ["inProgress", "In progress"],
  ["completed", "Completed"],
  ["notStarted", "Not started"],
  ["unknown", "Status unavailable"],
] as const;

const AllCollectionsScreen = (props: AllCollectionsProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const collections = useCollections();
  const badges = useYourBadges();
  const memberships = useCollectionMemberships(
    (collections.data ?? []).map(({ id }) => id),
  );
  const tried = useCollectionTried();
  const routes = props.navigation.getState().routes;
  const previous =
    routes[routes.findIndex(({ key }) => key === props.route.key) - 1]?.name;
  const backLabel =
    previous === "SearchBeers"
      ? "Back to Discover"
      : previous === "YourBeers"
        ? "Back to Passport"
        : previous === "Collection"
          ? "Back to collection"
          : "Back to Home";
  const badgeById = new Map(
    (badges.data ?? []).map((badge) => [badge.collection.id, badge]),
  );
  const readConfirmed = badges.isSuccess && !badges.isPaused && !badges.isError;
  const rows = (collections.data ?? [])
    .filter(({ id }) => {
      const membership = memberships.states.get(id);
      return membership?.kind !== "ready" || membership.data.length !== 0;
    })
    .map((collection) => {
      const membership = memberships.states.get(collection.id);
      return {
        collection,
        status: collectionStatus(badgeById.get(collection.id), readConfirmed),
        count: collectionCounts(
          membership?.kind === "ready" ? membership.data : undefined,
          tried.ids,
        ),
      };
    });

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <View style={[styles.header, { paddingHorizontal: theme.spacing.xl }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          style={styles.iconButton}
          onPress={() => {
            if (props.navigation.canGoBack()) props.navigation.goBack();
            else navigation.navigate("HomeTab");
          }}
        >
          <BeerDetailArtwork name="back" size={30} />
        </Pressable>
        <CollectionArtwork name="plane" size={48} />
        <AppText
          variant="display"
          color="title"
          accessibilityRole="header"
          style={[styles.heading, { fontFamily: theme.fontFamilies.display }]}
        >
          Collections
        </AppText>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: theme.spacing.xl,
            paddingBottom: theme.spacing.xxxxl,
            gap: theme.spacing.xl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {collections.isPending && !collections.isPaused && !collections.data ? (
          <ActivityIndicator
            accessibilityLabel="Loading collections"
            color={theme.colors.highlight}
          />
        ) : !collections.data ? (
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
            <Button
              label="Try again"
              accessibilityLabel="Retry loading collections"
              variant="highlight"
              onPress={() => void collections.refetch()}
            />
          </Card>
        ) : rows.length === 0 ? (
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
            {[...memberships.states.values()].some(
              (state) => state.kind === "loading",
            ) && (
              <ActivityIndicator
                accessibilityLabel="Loading collection membership"
                color={theme.colors.highlight}
              />
            )}
            {[...memberships.states.values()].some(
              (state) => state.kind === "unavailable",
            ) && (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={styles.stateCard}
              >
                <AppText variant="bodySmall" color="textSecondary">
                  Some collection contents couldn’t be checked. Those
                  collections remain listed.
                </AppText>
                <Button
                  label="Retry contents"
                  accessibilityLabel="Retry loading collection membership"
                  variant="ghost"
                  onPress={() => void memberships.retry()}
                />
              </Card>
            )}
            {!readConfirmed && (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="lg"
                style={styles.stateCard}
              >
                <AppText variant="bodySmall" color="textSecondary">
                  {badges.isPending && !badges.isPaused
                    ? "Checking your progress…"
                    : badges.isPaused
                      ? "Progress is waiting for a connection."
                      : "Progress is temporarily unavailable."}
                </AppText>
                {(!badges.isPending || badges.isPaused) && (
                  <Button
                    label="Retry progress"
                    accessibilityLabel="Retry loading collection progress"
                    variant="ghost"
                    onPress={() => void badges.refetch()}
                  />
                )}
              </Card>
            )}
            {sections.map(([kind, title]) => {
              const group = rows.filter(({ status }) => status.kind === kind);
              if (!group.length) return null;
              return (
                <View key={kind} style={styles.section}>
                  <AppText
                    variant="title"
                    color="title"
                    accessibilityRole="header"
                    style={{ fontFamily: theme.fontFamilies.display }}
                  >
                    {title}
                  </AppText>
                  {group.map(({ collection, status, count }) => (
                    <CollectionRow
                      key={collection.id}
                      name={collection.name}
                      description={collection.description}
                      status={status}
                      count={count}
                      onPress={() =>
                        navigation.navigate("Collection", {
                          collection_id: collection.id,
                        })
                      }
                    />
                  ))}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

function CollectionRow({
  name,
  description,
  status,
  count,
  onPress,
}: {
  name: string;
  description: string;
  status: CollectionStatus;
  count?: { total: number; tried: number | undefined };
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const label =
    status.kind === "completed"
      ? "Stamp earned"
      : status.kind === "inProgress"
        ? `In progress · ${status.percent}%`
        : status.kind === "notStarted"
          ? "Not started"
          : "Progress unavailable";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${name} collection, ${label}`}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.76 : 1 })}
    >
      <Card
        color={status.kind === "notStarted" ? "surfaceMuted" : "surface"}
        elevation="none"
        radius="lg"
        padding="lg"
        style={[styles.card, { borderColor: colors.borderMuted }]}
      >
        <View style={styles.art}>
          {status.kind === "completed" ? (
            <CollectionArtwork name="stamp" size={48} />
          ) : (
            <DiscoverArtwork name="globe" size={42} />
          )}
        </View>
        <View style={styles.copy}>
          <AppText
            variant="title"
            color={status.kind === "notStarted" ? "textSecondary" : "title"}
          >
            {name}
          </AppText>
          {status.kind === "inProgress" ? (
            <CollectionProgress percent={status.percent} count={count} />
          ) : (
            <AppText
              variant="bodySmall"
              color={
                status.kind === "completed"
                  ? "accentEarnedLine"
                  : "textSecondary"
              }
              weight="semibold"
            >
              {label}
              {count && status.kind === "notStarted"
                ? ` · ${count.total} beers`
                : ""}
            </AppText>
          )}
          {description ? (
            <AppText variant="bodySmall" color="textSecondary">
              {description}
            </AppText>
          ) : null}
        </View>
        {status.kind === "completed" ? (
          <BeerDetailArtwork name="tried" size={28} />
        ) : (
          <Ionicons
            name="chevron-forward"
            size={19}
            color={colors.textSecondary}
            accessible={false}
          />
        )}
      </Card>
    </Pressable>
  );
}

export default AllCollectionsScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { flex: 1 },
  content: { paddingTop: 16 },
  stateCard: { gap: 12 },
  section: { gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  art: { width: 52, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 5 },
});
