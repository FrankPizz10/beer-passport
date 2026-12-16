import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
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
        <View style={styles.heading}>
          <AppText variant="title" color="title" accessibilityRole="header">
            My collections
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
            Your in-progress and not-started collections.
          </AppText>
        </View>
        {collections.isPending ? (
          <Loading label="Loading your collections…" />
        ) : collections.isError ? (
          <RetryCard
            message="Collections couldn’t be loaded, so your collection list is unavailable."
            label="Retry loading Passport collections"
            onRetry={() => void collections.refetch()}
          />
        ) : badges.isPending ? (
          <Loading label="Loading collection progress…" />
        ) : badges.isError ? (
          <RetryCard
            message="Collection progress couldn’t be loaded. Retry before checking which collections you’ve started."
            label="Retry loading Passport collection progress"
            onRetry={() => void badges.refetch()}
          />
        ) : personalCollections.length === 0 ? (
          <Card color="surfaceMuted" elevation="none" radius="lg" padding="lg">
            <AppText variant="body" color="textSecondary">
              {collections.data.length === 0
                ? "There are no collections available yet."
                : "You’ve completed every available collection. Your earned badges are below."}
            </AppText>
          </Card>
        ) : (
          <View style={styles.list}>
            {inProgress.length > 0 && (
              <View style={styles.group}>
                <AppText
                  variant="bodySmall"
                  color="textSecondary"
                  weight="semibold"
                >
                  IN PROGRESS
                </AppText>
                {inProgress.map((collection) => (
                  <CollectionRow
                    key={collection.id}
                    name={collection.name}
                    progress={badgeByCollectionId.get(collection.id)?.progress}
                    onPress={() => onCollectionPress(collection.id)}
                  />
                ))}
              </View>
            )}
            {notStarted.length > 0 && (
              <View style={styles.group}>
                <AppText
                  variant="bodySmall"
                  color="textSecondary"
                  weight="semibold"
                >
                  NOT STARTED
                </AppText>
                {notStarted.map((collection) => (
                  <CollectionRow
                    key={collection.id}
                    name={collection.name}
                    onPress={() => onCollectionPress(collection.id)}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.heading}>
          <AppText variant="title" color="title" accessibilityRole="header">
            My badges
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
            Badges the server has confirmed you’ve earned.
          </AppText>
        </View>
        {badges.isPending ? (
          <Loading label="Loading badges…" />
        ) : badges.isError ? (
          <RetryCard
            message="Your badges couldn’t be loaded. Check your connection and retry."
            label="Retry loading Passport badges"
            onRetry={() => void badges.refetch()}
          />
        ) : earnedBadges.length === 0 ? (
          <Card color="surfaceMuted" elevation="none" radius="lg" padding="lg">
            <AppText variant="body" color="textSecondary">
              No badges earned yet. Completed collection badges will be kept
              here.
            </AppText>
          </Card>
        ) : (
          <View style={styles.list}>
            {earnedBadges.map((badge) => (
              <Pressable
                key={badge.id}
                accessibilityRole="button"
                accessibilityLabel={
                  "View earned " + badge.collection.name + " badge"
                }
                onPress={() => onCollectionPress(badge.collection.id)}
                style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
              >
                <Card
                  color="surfaceInverse"
                  elevation="none"
                  radius="lg"
                  padding="lg"
                  style={styles.badgeRow}
                >
                  <Ionicons
                    name="ribbon"
                    size={23}
                    color={theme.colors.accentEarned}
                  />
                  <View style={styles.copy}>
                    <AppText
                      variant="body"
                      color="textInverse"
                      weight="semibold"
                    >
                      {badge.collection.name}
                    </AppText>
                    <AppText variant="bodySmall" color="textInverse">
                      Earned badge
                    </AppText>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={19}
                    color={theme.colors.textInverse}
                  />
                </Card>
              </Pressable>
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
      : Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        "Open " +
        name +
        (percent === undefined ? ", not started" : ", in progress")
      }
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
    >
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={[
          styles.collectionRow,
          { borderColor: theme.colors.borderMuted },
        ]}
      >
        <View style={styles.copy}>
          <AppText variant="body" color="title" weight="semibold">
            {name}
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
            {percent === undefined
              ? "Not started"
              : "In progress · " + percent + "%"}
          </AppText>
        </View>
        <Ionicons
          name="chevron-forward"
          size={19}
          color={theme.colors.textSecondary}
        />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 28, marginTop: 30 },
  section: { gap: 14 },
  heading: { gap: 4 },
  list: { gap: 12 },
  group: { gap: 9 },
  loading: { alignItems: "center", gap: 10, padding: 20 },
  retryCopy: { marginBottom: 14 },
  collectionRow: {
    alignItems: "center",
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
  },
  badgeRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  copy: { flex: 1, gap: 3 },
});
