import React from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { CollectionLeadingIcon } from "../collections/CollectionArtwork";
import type { SavedCollectionProgress } from "./useSavedCollectionProgress";

/** Server-confirmed save feedback stays in the detail, leaving Try and Like available. */
export function PassportSaved({
  progress,
  onViewPassport,
}: {
  progress: SavedCollectionProgress;
  onViewPassport: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card
      color="surface"
      elevation="none"
      radius="xl"
      padding="lg"
      style={[styles.card, { borderColor: colors.borderMuted }]}
    >
      <View accessibilityLiveRegion="polite" style={styles.message}>
        <AppText variant="title" color="title">
          Added to your passport
        </AppText>
        {progress.state === "ready" && (
          <View style={styles.progress}>
            <CollectionLeadingIcon
              completed={progress.badge.earned}
              size={40}
            />
            <View style={styles.copy}>
              <AppText weight="semibold" color="title">
                {progress.newlyEarned
                  ? "Stamp earned"
                  : progress.badge.earned
                    ? "Earned stamp"
                    : "Collection progress"}
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                {progress.badge.collection.name}
              </AppText>
              {!progress.badge.earned && (
                <AppText variant="bodySmall" color="textSecondary">
                  {Math.min(
                    99,
                    Math.round(Math.max(0, progress.badge.progress) * 100),
                  )}
                  % complete
                </AppText>
              )}
            </View>
          </View>
        )}
        {(progress.state === "loading" || progress.state === "unavailable") && (
          <AppText variant="bodySmall" color="textSecondary">
            {progress.state === "loading"
              ? "Checking collection progress…"
              : "Collection progress is temporarily unavailable."}
          </AppText>
        )}
      </View>
      <Button
        label="View Passport"
        accessibilityLabel="View your Passport"
        variant="ghost"
        onPress={onViewPassport}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, gap: 8 },
  message: { gap: 8 },
  progress: { flexDirection: "row", alignItems: "center", gap: 8 },
  copy: { flex: 1, gap: 4 },
});
