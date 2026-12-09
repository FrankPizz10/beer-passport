import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import type { YourBeersProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";
import { useYourBeers } from "./useYourBeers";
import type { BeerResponse } from "../../api/schemas/beer";
import { PassportCollectionsSections } from "./PassportCollectionsSections";

const YourBeersScreen = (props: YourBeersProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { profile, retryProfile } = useAuthContext();
  const [selection, setSelection] = useState<"tried" | "liked">("tried");
  const userId = profile.status === "loaded" ? profile.profile.id : undefined;
  const { triedQuery, likedQuery, triedBeers, likedBeers } =
    useYourBeers(userId);
  const beers = selection === "tried" ? triedBeers : likedBeers;
  const selectedQuery = selection === "tried" ? triedQuery : likedQuery;
  const isLoading =
    profile.status === "loading" ||
    (profile.status === "loaded" && selectedQuery.isPending);

  const openBeer = (beerId: number) =>
    navigation.navigate("Beer", { beer_id: beerId });

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heading}>
          <AppText variant="bodySmall" color="textSecondary" weight="semibold">
            YOUR COLLECTION
          </AppText>
          <AppText
            variant="display"
            color="title"
            accessibilityRole="header"
            style={styles.title}
          >
            My passport
          </AppText>
          <AppText variant="body" color="textSecondary">
            A little record of the beers you’ve discovered.
          </AppText>
        </View>

        <View style={styles.summaryRow}>
          <Card
            color="surfaceInverse"
            elevation="none"
            radius="xl"
            padding="xl"
            style={styles.summaryCard}
          >
            <Ionicons
              name="book-outline"
              size={21}
              color={theme.colors.accentEarned}
            />
            <AppText
              variant="title"
              color="textInverse"
              style={styles.summaryValue}
            >
              {triedBeers?.length ?? "—"}
            </AppText>
            <AppText variant="bodySmall" color="textInverse">
              tried
            </AppText>
          </Card>
          <Card
            color="surfaceMuted"
            elevation="none"
            radius="xl"
            padding="xl"
            style={styles.summaryCard}
          >
            <Ionicons
              name="heart-outline"
              size={21}
              color={theme.colors.highlight}
            />
            <AppText variant="title" color="title" style={styles.summaryValue}>
              {likedBeers?.length ?? "—"}
            </AppText>
            <AppText variant="bodySmall" color="textSecondary">
              favorites
            </AppText>
          </Card>
        </View>

        <View
          style={[
            styles.segment,
            { backgroundColor: theme.colors.surfaceMuted },
          ]}
        >
          <SegmentButton
            label="Tried"
            count={triedBeers?.length}
            selected={selection === "tried"}
            onPress={() => setSelection("tried")}
          />
          <SegmentButton
            label="Favorites"
            count={likedBeers?.length}
            selected={selection === "liked"}
            onPress={() => setSelection("liked")}
          />
        </View>

        {isLoading ? (
          <View style={styles.status}>
            <ActivityIndicator color={theme.colors.highlight} size="large" />
            <AppText
              variant="bodySmall"
              color="textSecondary"
              style={styles.statusCopy}
            >
              Gathering your passport…
            </AppText>
          </View>
        ) : profile.status === "error" ? (
          <Card color="surfaceMuted" elevation="none" radius="lg" padding="xxl">
            <AppText
              variant="body"
              color="textSecondary"
              style={styles.errorCopy}
            >
              {profile.message}
            </AppText>
            <Button
              label="Retry"
              accessibilityLabel="Retry loading your profile"
              variant="highlight"
              onPress={retryProfile}
              style={styles.retryButton}
            />
          </Card>
        ) : selectedQuery.isError ? (
          <Card color="surfaceMuted" elevation="none" radius="lg" padding="xxl">
            <AppText
              variant="body"
              color="textSecondary"
              style={styles.errorCopy}
            >
              {selection === "tried"
                ? "Your tried beers could not be loaded. Check your connection and try again."
                : "Your favorites could not be loaded. Check your connection and try again."}
            </AppText>
            <Button
              label="Retry"
              accessibilityLabel={
                selection === "tried"
                  ? "Retry loading tried beers"
                  : "Retry loading favorites"
              }
              variant="highlight"
              onPress={() => selectedQuery.refetch()}
              style={styles.retryButton}
            />
          </Card>
        ) : beers && beers.length > 0 ? (
          <View style={styles.list}>
            {beers.map((beer) => (
              <PassportBeerRow
                key={beer.id}
                beer={beer}
                onPress={() => openBeer(beer.id)}
              />
            ))}
          </View>
        ) : (
          <Card
            color="surfaceMuted"
            elevation="none"
            radius="xl"
            padding="xxxl"
            style={styles.emptyCard}
          >
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <Ionicons
                name={selection === "tried" ? "book-outline" : "heart-outline"}
                size={25}
                color={theme.colors.highlight}
              />
            </View>
            <AppText
              variant="title"
              color="title"
              accessibilityRole="header"
              style={styles.emptyTitle}
            >
              {selection === "tried"
                ? "Your passport is ready"
                : "Your favorites live here"}
            </AppText>
            <AppText variant="body" color="textSecondary" align="center">
              {selection === "tried"
                ? "Find a beer you’ve enjoyed and add the first entry to your collection."
                : "When a beer becomes a favorite, save it here for next time."}
            </AppText>
            <Button
              label="Explore beers"
              accessibilityLabel="Explore beers to add to your passport"
              variant="highlight"
              onPress={() => navigation.navigate("SearchBeers")}
              style={styles.exploreButton}
            />
          </Card>
        )}

        <PassportCollectionsSections
          onCollectionPress={(collectionId) =>
            navigation.navigate("Collection", { collection_id: collectionId })
          }
        />
      </ScrollView>
    </SafeAreaView>
  );
};

function SegmentButton({
  label,
  count,
  selected,
  onPress,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.segmentButton,
        selected
          ? { backgroundColor: theme.colors.surface, elevation: 1 }
          : null,
        { opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <AppText
        variant="bodySmall"
        color={selected ? "title" : "textSecondary"}
        weight="semibold"
      >
        {count === undefined ? label : label + " · " + count}
      </AppText>
    </Pressable>
  );
}

function PassportBeerRow({
  beer,
  onPress,
}: {
  beer: BeerResponse;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={"View " + beer.name}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
    >
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={[styles.beerRow, { borderColor: theme.colors.borderMuted }]}
      >
        <View
          style={[
            styles.beerMark,
            { backgroundColor: theme.colors.surfaceMuted },
          ]}
        >
          <AppText variant="title" color="highlight" weight="bold">
            {beer.name.slice(0, 1).toUpperCase()}
          </AppText>
        </View>
        <View style={styles.beerCopy}>
          <AppText
            variant="body"
            color="title"
            weight="semibold"
            numberOfLines={2}
          >
            {beer.name}
          </AppText>
          <AppText variant="bodySmall" color="textSecondary" numberOfLines={1}>
            {beer.brewery?.name ?? beer.style?.style_name ?? "Beer"}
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

export default YourBeersScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36 },
  heading: { marginBottom: 20 },
  title: { marginTop: 4, marginBottom: 4 },
  summaryRow: { flexDirection: "row", gap: 12, marginBottom: 20 },
  summaryCard: { flex: 1, minHeight: 112 },
  summaryValue: { marginTop: 8 },
  segment: {
    borderRadius: 14,
    flexDirection: "row",
    padding: 4,
    marginBottom: 18,
  },
  segmentButton: {
    alignItems: "center",
    borderRadius: 11,
    flex: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 10,
  },
  list: { gap: 10 },
  beerRow: {
    alignItems: "center",
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
  },
  beerMark: {
    alignItems: "center",
    borderRadius: 10,
    height: 54,
    justifyContent: "center",
    width: 50,
  },
  beerCopy: { flex: 1, gap: 3 },
  status: { alignItems: "center", justifyContent: "center", minHeight: 160 },
  statusCopy: { marginTop: 12 },
  errorCopy: { marginBottom: 16 },
  retryButton: { alignSelf: "flex-start" },
  emptyCard: { alignItems: "center" },
  emptyIcon: {
    alignItems: "center",
    borderRadius: 30,
    height: 58,
    justifyContent: "center",
    width: 58,
    marginBottom: 10,
  },
  emptyTitle: { marginBottom: 8, textAlign: "center" },
  exploreButton: { marginTop: 18, minWidth: 190 },
});
