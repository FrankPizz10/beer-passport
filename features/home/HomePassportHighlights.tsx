import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { EarnedBadgeStamp } from "../../components/EarnedBadgeStamp";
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
  const { colors, fontFamilies } = useTheme();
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
  // An unfinished collection can round to 100; only the server's earned
  // flag determines whether it appears among earned stamps.
  const progress = next ? Math.min(99, Math.round(next.progress * 100)) : 0;
  const progressLabel =
    progress > 0 ? progress + "% complete" : "Less than 1% complete";
  const collectionPending = collections.isPending || badges.isPending;
  const collectionError = collections.isError || badges.isError;
  const paused =
    (collections.isPending && collections.fetchStatus === "paused") ||
    (badges.isPending && badges.fetchStatus === "paused");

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
      ) : paused ? (
        <Card color="surface" elevation="none" radius="xl" padding="lg">
          <AppText color="textSecondary">
            Collection progress is available when you reconnect.
          </AppText>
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
            <View style={styles.collectionCopy}>
              <AppText
                variant="title"
                color="title"
                style={{
                  fontFamily: fontFamilies.display,
                  fontWeight: "normal",
                }}
              >
                {next ? "Pick up where you left off" : "Explore collections"}
              </AppText>
              <AppText color="textSecondary">
                {next
                  ? next.collection.name
                  : showOnboarding
                    ? "Find a collection to start your passport."
                    : "Find your next collection."}
              </AppText>
              {next && (
                <>
                  <View
                    accessibilityRole="progressbar"
                    accessibilityLabel="Collection progress"
                    accessibilityValue={{
                      min: 0,
                      max: 100,
                      now: progress,
                      text: progressLabel,
                    }}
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
          style={{ fontFamily: fontFamilies.display, fontWeight: "normal" }}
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
        ) : badges.isPending && badges.fetchStatus === "paused" ? (
          <AppText color="textSecondary">
            Reconnect to load your stamps.
          </AppText>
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
              <EarnedBadgeStamp
                key={badge.id}
                name={badge.collection.name}
                onPress={() => openCollection(badge.collection.id)}
              />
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
});
