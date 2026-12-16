import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import type { SavedCollectionProgress } from "./useSavedCollectionProgress";

export function PassportSaved({
  beerName,
  progress,
  returnLabel,
  onReturn,
  onViewPassport,
}: {
  beerName: string;
  progress: SavedCollectionProgress;
  returnLabel: string;
  onReturn: () => void;
  onViewPassport: () => void;
}) {
  const { colors, spacing } = useTheme();

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <View style={[styles.header, { paddingHorizontal: spacing.xl }]}>
        <MaterialCommunityIcons
          name="hops"
          size={28}
          color={colors.accentEarnedLine}
          accessible={false}
        />
        <AppText variant="title" color="title" style={styles.serif}>
          BeerPassport
        </AppText>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: spacing.xl },
        ]}
      >
        <View style={styles.spaceAbove} />
        <View style={[styles.reward, { marginBottom: spacing.xxl }]}>
          <View
            style={styles.illustration}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={styles.rays}>
              {[-25, 0, 25].map((angle) => (
                <View
                  key={angle}
                  style={[
                    styles.ray,
                    {
                      backgroundColor: colors.accentEarnedLine,
                      transform: [{ rotate: `${angle}deg` }],
                    },
                  ]}
                />
              ))}
            </View>
            <View
              style={[
                styles.stamp,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.accentEarnedLine,
                },
              ]}
            >
              <View
                style={[
                  styles.stampBorder,
                  { borderColor: colors.accentEarnedLine },
                ]}
              >
                <MaterialCommunityIcons
                  name="hops"
                  size={65}
                  color={colors.accentEarnedLine}
                />
              </View>
            </View>
            <View style={styles.rays}>
              {[25, 0, -25].map((angle) => (
                <View
                  key={angle}
                  style={[
                    styles.ray,
                    {
                      backgroundColor: colors.accentEarnedLine,
                      transform: [{ rotate: `${angle}deg` }],
                    },
                  ]}
                />
              ))}
            </View>
          </View>
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={styles.message}
          >
            <AppText
              variant="display"
              color="title"
              align="center"
              accessibilityRole="header"
              style={[styles.serif, styles.title]}
            >
              Added to your passport
            </AppText>
            <AppText variant="title" color="title" align="center">
              {beerName}
            </AppText>
          </View>
        </View>
        {progress.state === "ready" && (
          <CollectionProgress progress={progress} />
        )}
        {(progress.state === "loading" || progress.state === "unavailable") && (
          <View accessibilityLiveRegion="polite">
            <AppText align="center" variant="bodySmall" color="textSecondary">
              {progress.state === "loading"
                ? "Checking collection progress…"
                : "Collection progress is temporarily unavailable."}
            </AppText>
          </View>
        )}
        <View style={[styles.spaceBelow, { marginTop: spacing.xxl }]} />
        <View style={styles.actions}>
          <Button
            label="View Passport"
            accessibilityLabel="View your Passport"
            variant="highlight"
            onPress={onViewPassport}
          />
          <Button
            label={returnLabel}
            accessibilityLabel={returnLabel}
            variant="ghost"
            onPress={onReturn}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function CollectionProgress({
  progress: { badge, newlyEarned },
}: {
  progress: Extract<SavedCollectionProgress, { state: "ready" }>;
}) {
  const { colors } = useTheme();
  const ratio = Math.min(1, Math.max(0, badge.progress));
  const percent = Math.min(99, Math.round(ratio * 100));

  return (
    <Card
      color="surface"
      elevation="none"
      radius="xl"
      padding="lg"
      style={[styles.card, { borderColor: colors.borderMuted }]}
    >
      <Ionicons
        name={badge.earned ? "ribbon" : "albums-outline"}
        size={25}
        color={colors.accentEarnedLine}
        accessible={false}
      />
      <View style={styles.cardCopy} accessibilityLiveRegion="polite">
        <AppText weight="bold" color="title">
          {newlyEarned
            ? "New badge earned"
            : badge.earned
              ? "Earned badge"
              : "Collection progress"}
        </AppText>
        <AppText variant="bodySmall" color="textSecondary">
          {badge.collection.name}
        </AppText>
        {!badge.earned && (
          <>
            <View
              style={[
                styles.track,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.borderMuted,
                },
              ]}
              importantForAccessibility="no"
            >
              <View
                style={[
                  styles.fill,
                  {
                    backgroundColor: colors.accentEarnedLine,
                    width: `${ratio * 100}%`,
                  },
                ]}
              />
            </View>
            <AppText variant="bodySmall" color="textSecondary">
              {percent ? `${percent}% complete` : "Less than 1% complete"}
            </AppText>
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 8 },
  serif: { fontFamily: Platform.select({ ios: "Georgia", android: "serif" }) },
  content: { flexGrow: 1, paddingTop: 32, paddingBottom: 20 },
  reward: { alignItems: "center", gap: 26 },
  illustration: { flexDirection: "row", alignItems: "center", gap: 14 },
  rays: { gap: 13 },
  ray: { width: 22, height: 2, borderRadius: 1 },
  stamp: {
    width: 146,
    height: 146,
    padding: 8,
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: 10,
    transform: [{ rotate: "-6deg" }],
  },
  stampBorder: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  message: { alignItems: "center", gap: 12 },
  title: { fontSize: 38, lineHeight: 43, maxWidth: 350 },
  card: { borderWidth: 1, flexDirection: "row", gap: 12 },
  cardCopy: { flex: 1, gap: 5 },
  track: {
    height: 8,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: 4 },
  spaceAbove: { flexGrow: 1 },
  spaceBelow: { flexGrow: 2 },
  actions: { gap: 8 },
});
