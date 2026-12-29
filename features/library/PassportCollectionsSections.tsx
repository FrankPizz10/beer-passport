import React from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { useCollections } from "../collections/hooks";
import { useYourBadges } from "./useYourBadges";

export function PassportCollectionsSections({
  onCollectionPress,
}: {
  onCollectionPress: (collectionId: number) => void;
}) {
  const theme = useTheme();
  const displayStyle = {
    fontFamily: theme.fontFamilies.display,
    fontWeight: "normal" as const,
  };
  const collections = useCollections();
  const badges = useYourBadges();
  const badgeByCollectionId = new Map(
    (badges.data ?? []).map((badge) => [badge.collection.id, badge]),
  );
  const personalCollections = (collections.data ?? []).filter(
    (collection) => !badgeByCollectionId.get(collection.id)?.earned,
  );
  const inProgress = personalCollections.filter((collection) =>
    badgeByCollectionId.has(collection.id),
  );
  // The server returns only started collections and earned badges. An absent
  // row is "not started" only after both requests have succeeded.
  const notStarted = personalCollections.filter(
    (collection) => !badgeByCollectionId.has(collection.id),
  );
  const earnedBadges = (badges.data ?? []).filter((badge) => badge.earned);

  return (
    <View style={styles.sections}>
      <View style={styles.section}>
        <AppText
          variant="title"
          color="title"
          accessibilityRole="header"
          style={displayStyle}
        >
          Collections
        </AppText>
        {collections.data === undefined &&
        collections.isPending &&
        collections.isFetching ? (
          <Loading label="Loading your collections…" />
        ) : collections.isError || collections.data === undefined ? (
          <RetryCard
            message={
              collections.isPaused
                ? "Your collections are waiting for a connection. Check your connection and retry."
                : "Collections couldn’t be loaded, so your collection list is unavailable."
            }
            label="Retry loading Passport collections"
            onRetry={() => void collections.refetch()}
          />
        ) : badges.data === undefined &&
          badges.isPending &&
          badges.isFetching ? (
          <Loading label="Loading collection progress…" />
        ) : badges.isError || badges.data === undefined ? (
          <RetryCard
            message={
              badges.isPaused
                ? "Collection progress is waiting for a connection. Check your connection and retry."
                : "Collection progress couldn’t be loaded. Retry before checking which collections you’ve started."
            }
            label="Retry loading Passport collection progress"
            onRetry={() => void badges.refetch()}
          />
        ) : personalCollections.length === 0 ? (
          <Card color="surfaceMuted" elevation="none" radius="lg" padding="lg">
            <AppText variant="body" color="textSecondary">
              {collections.data.length === 0
                ? "There are no collections available yet."
                : "You’ve completed every available collection. Your passport stamps are below."}
            </AppText>
          </Card>
        ) : (
          <View>
            {[...inProgress, ...notStarted].map((collection) => (
              <CollectionRow
                key={collection.id}
                name={collection.name}
                progress={badgeByCollectionId.get(collection.id)?.progress}
                onPress={() => onCollectionPress(collection.id)}
              />
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <AppText
          variant="title"
          color="title"
          accessibilityRole="header"
          style={displayStyle}
        >
          Passport stamps
        </AppText>
        {badges.data === undefined && badges.isPending && badges.isFetching ? (
          <Loading label="Loading passport stamps…" />
        ) : badges.isError || badges.data === undefined ? (
          <RetryCard
            message={
              badges.isPaused
                ? "Your passport stamps are waiting for a connection. Check your connection and retry."
                : "Your passport stamps couldn’t be loaded. Check your connection and retry."
            }
            label="Retry loading Passport stamps"
            onRetry={() => void badges.refetch()}
          />
        ) : earnedBadges.length === 0 ? (
          <Card color="surfaceMuted" elevation="none" radius="lg" padding="lg">
            <AppText variant="body" color="textSecondary">
              Complete a collection to earn your first passport stamp.
            </AppText>
          </Card>
        ) : (
          <View style={styles.badgeStamps}>
            {earnedBadges.map((badge) => (
              <PassportStamp
                key={badge.id}
                name={badge.collection.name}
                onPress={() => onCollectionPress(badge.collection.id)}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function Loading({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.colors.highlight} />
      <AppText variant="bodySmall" color="textSecondary">
        {label}
      </AppText>
    </View>
  );
}

function RetryCard({
  message,
  label,
  onRetry,
}: {
  message: string;
  label: string;
  onRetry: () => void;
}) {
  return (
    <Card color="surfaceMuted" elevation="none" radius="lg" padding="lg">
      <AppText variant="body" color="textSecondary" style={styles.retryCopy}>
        {message}
      </AppText>
      <Button
        label="Retry"
        accessibilityLabel={label}
        variant="highlight"
        onPress={onRetry}
      />
    </Card>
  );
}

function CollectionRow({
  name,
  progress,
  onPress,
}: {
  name: string;
  progress?: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const percent =
    progress === undefined
      ? undefined
      : Math.min(99, Math.round(Math.min(1, Math.max(0, progress)) * 100));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${name}, ${percent === undefined ? "not started" : `in progress, ${percent}%`}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.collectionRow,
        {
          borderBottomColor: theme.colors.divider,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <View style={styles.copy}>
        <AppText
          variant="body"
          color={percent === undefined ? "textSecondary" : "title"}
          weight="semibold"
        >
          {name}
        </AppText>
        {percent === undefined ? (
          <AppText variant="bodySmall" color="textSecondary">
            Not started
          </AppText>
        ) : (
          <View
            style={[
              styles.track,
              { backgroundColor: theme.colors.borderMuted },
            ]}
          >
            <View
              style={[
                styles.fill,
                {
                  backgroundColor: theme.colors.accentEarnedLine,
                  width: `${percent}%`,
                },
              ]}
            />
          </View>
        )}
      </View>
      {percent !== undefined && (
        <AppText
          variant="bodySmall"
          color="accentEarnedLine"
          weight="semibold"
          align="right"
          style={styles.percent}
        >
          {percent}%
        </AppText>
      )}
      <Ionicons
        name="chevron-forward"
        size={18}
        color={theme.colors.textSecondary}
      />
    </Pressable>
  );
}

function PassportStamp({
  name,
  onPress,
}: {
  name: string;
  onPress: () => void;
}) {
  const { mode } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View earned ${name} passport stamp`}
      onPress={onPress}
      style={({ pressed }) => [styles.stamp, { opacity: pressed ? 0.76 : 1 }]}
    >
      <Image
        testID="passport-artwork-stamp"
        source={
          mode === "dark"
            ? require("../../assets/heritage/passport/stamp-night.png")
            : require("../../assets/heritage/passport/stamp-day.png")
        }
        accessible={false}
        resizeMode="contain"
        style={styles.stampArt}
      />
      <AppText
        variant="bodySmall"
        color="title"
        align="center"
        weight="semibold"
      >
        {name}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 24 },
  section: { gap: 8 },
  loading: { alignItems: "center", gap: 10, padding: 20 },
  retryCopy: { marginBottom: 14 },
  collectionRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    paddingVertical: 12,
    minHeight: 64,
  },
  badgeStamps: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  copy: { flex: 1, gap: 7 },
  track: { height: 5, borderRadius: 3, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
  percent: { minWidth: 42 },
  stamp: { width: "30%", minWidth: 96, alignItems: "center", gap: 3 },
  stampArt: { width: 96, height: 128 },
});
