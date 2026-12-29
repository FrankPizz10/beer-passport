import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useTheme } from "../../theme/ThemeProvider";
import { useCollections } from "../collections/hooks";
import { useYourBadges } from "../library/useYourBadges";
import { HomeArtwork } from "../home/HomeArtwork";
import { DiscoverArtwork } from "./DiscoverArtwork";

export function DiscoverCollections({
  openCollection,
  openAll,
}: {
  openCollection: (id: number) => void;
  openAll: () => void;
}) {
  const { colors, fontFamilies } = useTheme();
  const collections = useCollections();
  const badges = useYourBadges();
  const progressById = new Map(
    (badges.isSuccess && !badges.isError ? badges.data : [])?.map((badge) => [
      badge.collection.id,
      badge,
    ]),
  );
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppText
          variant="title"
          color="title"
          accessibilityRole="header"
          style={{ fontFamily: fontFamilies.display, fontWeight: "normal" }}
        >
          Collections
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Browse all available collections"
          onPress={openAll}
          style={styles.action}
        >
          <AppText color="accentEarnedLine" weight="semibold">
            See all ›
          </AppText>
        </Pressable>
      </View>
      {collections.isPending && !collections.isPaused ? (
        <ActivityIndicator
          accessibilityLabel="Loading collections"
          color={colors.accentEarnedLine}
        />
      ) : collections.isError || (collections.isPaused && !collections.data) ? (
        <View style={styles.state}>
          <AppText color="textSecondary">
            {collections.isPaused
              ? "Collections are waiting for a connection."
              : "Collections couldn’t load."}
          </AppText>
          <Button
            label="Try again"
            accessibilityLabel="Retry Discover collections"
            variant="ghost"
            onPress={() => void collections.refetch()}
          />
        </View>
      ) : !collections.data?.length ? (
        <AppText color="textSecondary">
          No collections are available yet.
        </AppText>
      ) : (
        <>
          {(badges.isError || (badges.isPaused && !badges.data)) && (
            <View style={styles.state}>
              <AppText color="textSecondary">
                Collection progress is unavailable.
              </AppText>
              <Button
                label="Retry progress"
                accessibilityLabel="Retry Discover collection progress"
                variant="ghost"
                onPress={() => void badges.refetch()}
              />
            </View>
          )}
          {collections.data.slice(0, 2).map((collection, index) => {
            const badge = progressById.get(collection.id);
            const percent =
              badge && Number.isFinite(badge.progress)
                ? badge.earned
                  ? 100
                  : Math.min(99, Math.max(0, Math.round(badge.progress * 100)))
                : undefined;
            return (
              <Pressable
                key={collection.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${collection.name} collection${percent === undefined ? "" : `, ${percent}%`}`}
                onPress={() => openCollection(collection.id)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderMuted,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <View
                  style={[styles.tile, { backgroundColor: colors.background }]}
                >
                  {index === 0 ? (
                    <HomeArtwork name="tried" size={38} />
                  ) : (
                    <DiscoverArtwork name="globe" size={38} />
                  )}
                </View>
                <View style={styles.copy}>
                  <AppText color="title" weight="semibold">
                    {collection.name}
                  </AppText>
                  {!!collection.description && (
                    <AppText
                      variant="bodySmall"
                      color="textSecondary"
                      numberOfLines={1}
                    >
                      {collection.description}
                    </AppText>
                  )}
                  {percent !== undefined && (
                    <View
                      accessibilityRole="progressbar"
                      accessibilityLabel="Collection progress"
                      accessibilityValue={{ min: 0, max: 100, now: percent }}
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
                            width: `${percent}%`,
                          },
                        ]}
                      />
                    </View>
                  )}
                </View>
                {percent !== undefined && (
                  <AppText color="title" weight="semibold">
                    {percent}%
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8, marginTop: 20 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  action: { minHeight: 44, justifyContent: "center" },
  state: { gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tile: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  copy: { flex: 1, gap: 3 },
  track: { height: 4, borderRadius: 4, overflow: "hidden", marginTop: 3 },
  fill: { height: "100%", borderRadius: 4 },
});
