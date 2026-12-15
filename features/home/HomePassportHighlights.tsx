import React from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { useCollections } from "../collections/hooks";
import { useYourBadges } from "../library/useYourBadges";

export function HomePassportHighlights({
  hasEmptyPassport,
  openCollection,
  exploreCollections,
  openBadges,
}: {
  hasEmptyPassport: boolean;
  openCollection: (id: number) => void;
  exploreCollections: () => void;
  openBadges: () => void;
}) {
  const { colors } = useTheme();
  const collections = useCollections();
  const badges = useYourBadges();
  const available = new Map(
    collections.data?.map((collection) => [collection.id, collection]),
  );
  const rows = badges.data ?? [];
  const earned = rows.filter((badge) => badge.earned);
  const showOnboarding =
    hasEmptyPassport &&
    !rows.some((badge) => badge.earned || badge.progress > 0);
  // Prefer the collection closest to completion. Use the collection ID
  // to break ties so server ordering changes do not shuffle the card.
  const next = rows
    .filter(
      (badge) =>
        !badge.earned &&
        badge.progress > 0 &&
        badge.progress < 1 &&
        available.has(badge.collection.id),
    )
    .sort(
      (a, b) => b.progress - a.progress || a.collection.id - b.collection.id,
    )[0];
  const progress = next ? Math.min(99, Math.round(next.progress * 100)) : 0;
  const progressLabel =
    progress > 0 ? progress + "% complete" : "Less than 1% complete";
  const collectionPending = collections.isPending || badges.isPending;
  const collectionError = collections.isError || badges.isError;

  return (
    <View style={styles.highlights}>
      {collectionError ? (
        <Card color="surface" elevation="none" radius="xl" padding="lg">
          <AppText color="textSecondary">
            Collection progress couldn’t load.
          </AppText>
          <Button
            label="Retry collection progress"
            accessibilityLabel="Retry collection progress"
            variant="ghost"
            onPress={() => {
              if (collections.isError) void collections.refetch();
              if (badges.isError) void badges.refetch();
            }}
          />
          <Button
            label="Explore collections"
            accessibilityLabel="Explore collections"
            variant="ghost"
            onPress={exploreCollections}
          />
        </Card>
      ) : collectionPending ? (
        <ActivityIndicator
          accessibilityLabel="Loading collection progress"
          color={colors.title}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            next
              ? `Continue ${next.collection.name}, ${progressLabel}`
              : "Explore collections"
          }
          onPress={
            next ? () => openCollection(next.collection.id) : exploreCollections
          }
          style={({ pressed }) => ({ opacity: pressed ? 0.76 : 1 })}
        >
          <Card
            color="surface"
            elevation="none"
            radius="xl"
            padding="xl"
            style={[styles.collection, { borderColor: colors.borderMuted }]}
          >
            <Ionicons
              name="albums-outline"
              size={29}
              color={colors.accentEarnedLine}
            />
            <View style={styles.collectionCopy}>
              <AppText weight="bold" color="title">
                {next ? "Continue collection" : "Explore collections"}
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                {next
                  ? next.collection.name
                  : showOnboarding
                    ? "Find a collection to start your passport."
                    : "Find your next collection."}
              </AppText>
              {next && (
                <>
                  <View
                    style={[
                      styles.track,
                      { backgroundColor: colors.borderMuted },
                    ]}
                  >
                    <View
                      style={[
                        styles.fill,
                        {
                          backgroundColor: colors.accentEarnedLine,
                          width: `${next.progress * 100}%`,
                        },
                      ]}
                    />
                  </View>
                  <AppText variant="bodySmall" color="textSecondary">
                    {progressLabel}
                  </AppText>
                </>
              )}
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={colors.textSecondary}
            />
          </Card>
        </Pressable>
      )}

      <View style={styles.stamps}>
        <AppText
          variant="title"
          color="title"
          accessibilityRole="header"
          style={styles.stampHeading}
        >
          My stamps
        </AppText>
        {badges.isError ? (
          <Button
            label="Retry loading stamps"
            accessibilityLabel="Retry loading stamps"
            variant="ghost"
            onPress={() => void badges.refetch()}
          />
        ) : badges.isPending ? (
          <ActivityIndicator
            accessibilityLabel="Loading your stamps"
            color={colors.title}
          />
        ) : earned.length === 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See your earned badges"
            onPress={openBadges}
            style={styles.emptyStamp}
          >
            <View
              style={[
                styles.emptyIcon,
                { borderColor: colors.accentEarnedLine },
              ]}
            >
              <Ionicons
                name="ribbon-outline"
                size={28}
                color={colors.accentEarnedLine}
              />
            </View>
            <View style={styles.collectionCopy}>
              <AppText weight="semibold" color="title">
                Your first stamp awaits
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                Complete a collection to earn it.
              </AppText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stampRow}
          >
            {earned.map((badge) => (
              <Pressable
                key={badge.id}
                accessibilityRole="button"
                accessibilityLabel={`View earned ${badge.collection.name} badge`}
                onPress={() => openCollection(badge.collection.id)}
                style={({ pressed }) => [
                  styles.stamp,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.accentEarnedLine,
                    opacity: pressed ? 0.76 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="ribbon-outline"
                  color={colors.accentEarnedLine}
                  size={34}
                />
                <AppText
                  variant="bodySmall"
                  color="title"
                  weight="semibold"
                  align="center"
                >
                  {badge.collection.name}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  highlights: { gap: 20 },
  collection: {
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  collectionCopy: { flex: 1, gap: 3 },
  track: { height: 8, borderRadius: 4, overflow: "hidden", marginVertical: 4 },
  fill: { height: "100%", borderRadius: 4 },
  stamps: { gap: 10 },
  stampHeading: {
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
  },
  emptyStamp: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 76,
  },
  emptyIcon: {
    alignItems: "center",
    justifyContent: "center",
    width: 62,
    height: 65,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 9,
  },
  stampRow: { gap: 10 },
  stamp: {
    width: 121,
    minHeight: 126,
    padding: 10,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
  },
});
