import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "../../components/AppText";

export function CollectionProgress({
  percent,
  count,
}: {
  percent: number;
  count?: { tried: number | undefined; total: number };
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View style={styles.labels}>
        {count && (
          <AppText variant="bodySmall" color="textSecondary">
            {count.tried === undefined
              ? `${count.total} beers`
              : `${count.tried} of ${count.total} beers`}
          </AppText>
        )}
        <AppText variant="bodySmall" color="accentEarnedLine" weight="semibold">
          {percent}%
        </AppText>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Collection progress ${percent}%`}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={[styles.track, { backgroundColor: colors.borderMuted }]}
      >
        <View
          style={[
            styles.fill,
            { width: `${percent}%`, backgroundColor: colors.accentEarnedLine },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 5 },
  labels: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 5,
  },
  track: { height: 5, borderRadius: 5, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 5 },
});
