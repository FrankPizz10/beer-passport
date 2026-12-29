import React, { useRef } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused, useNavigation } from "@react-navigation/native";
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
  const isFocused = useIsFocused();
  const { profile, retryProfile } = useAuthContext();
  const selection = props.route?.params?.section ?? "tried";
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const beerListY = useRef<number | undefined>(undefined);
  const tabsHeight = useRef<number | undefined>(undefined);
  const pendingScroll = useRef(false);
  const scrollToBeerList = () => {
    if (beerListY.current === undefined || tabsHeight.current === undefined) {
      pendingScroll.current = true;
      return;
    }
    pendingScroll.current = false;
    scroll.current?.scrollTo({
      y: Math.max(0, beerListY.current - tabsHeight.current),
      animated: true,
    });
  };
  const finishPendingScroll = () => {
    if (pendingScroll.current) scrollToBeerList();
  };
  const setSelection = (section: "tried" | "liked") => {
    navigation.setParams({ section });
    scrollToBeerList();
  };
  const userId = profile.status === "loaded" ? profile.profile.id : undefined;
  const { triedQuery, likedQuery, triedBeers, likedBeers } =
    useYourBeers(userId);
  const beers = selection === "tried" ? triedBeers : likedBeers;
  const selectedQuery = selection === "tried" ? triedQuery : likedQuery;
  const isLoading =
    profile.status === "loading" ||
    (profile.status === "loaded" &&
      selectedQuery.isPending &&
      !selectedQuery.isPaused);

  const openBeer = (beerId: number) =>
    navigation.navigate("Beer", { beer_id: beerId });

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      {isFocused && (
        <StatusBar
          barStyle={theme.mode === "dark" ? "light-content" : "dark-content"}
        />
      )}
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.page, styles.heading]}>
          <AppText
            variant="display"
            color="title"
            accessibilityRole="header"
            style={[
              styles.title,
              { fontFamily: theme.fontFamilies.display, fontWeight: "normal" },
            ]}
          >
            My passport
          </AppText>
          <Image
            testID="passport-artwork-plane"
            source={
              theme.mode === "dark"
                ? require("../../assets/heritage/passport/plane-night.png")
                : require("../../assets/heritage/passport/plane-day.png")
            }
            accessible={false}
            resizeMode="contain"
            style={styles.plane}
          />
        </View>

        <View
          style={[styles.page, { backgroundColor: theme.colors.background }]}
          onLayout={({ nativeEvent }) => {
            tabsHeight.current = nativeEvent.layout.height;
            finishPendingScroll();
          }}
          accessibilityRole="tablist"
          accessibilityLabel="Passport beer collections"
        >
          <View style={styles.segment}>
            <SegmentButton
              label="Tried"
              icon="book-outline"
              count={triedBeers?.length}
              selected={selection === "tried"}
              onPress={() => setSelection("tried")}
            />
            <SegmentButton
              label="Likes"
              icon="heart"
              count={likedBeers?.length}
              selected={selection === "liked"}
              onPress={() => setSelection("liked")}
            />
          </View>
        </View>

        <View style={[styles.page, styles.collections]}>
          <PassportCollectionsSections
            onCollectionPress={(collectionId) =>
              navigation.navigate("Collection", { collection_id: collectionId })
            }
          />
        </View>

        <View
          testID="passport-beer-list"
          style={[styles.page, styles.beers]}
          onLayout={({ nativeEvent }) => {
            beerListY.current = nativeEvent.layout.y;
            finishPendingScroll();
          }}
        >
          <AppText
            variant="title"
            color="title"
            accessibilityRole="header"
            style={{
              fontFamily: theme.fontFamilies.display,
              fontWeight: "normal",
            }}
          >
            {selection === "tried" ? "Tried beers" : "Liked beers"}
          </AppText>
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
            <Card
              color="surfaceMuted"
              elevation="none"
              radius="lg"
              padding="xxl"
            >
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
          ) : selectedQuery.isError ||
            (selectedQuery.isPaused && !selectedQuery.data) ? (
            <Card
              color="surfaceMuted"
              elevation="none"
              radius="lg"
              padding="xxl"
            >
              <AppText
                variant="body"
                color="textSecondary"
                style={styles.errorCopy}
              >
                {selection === "tried"
                  ? "Your tried beers could not be loaded. Check your connection and try again."
                  : "Your liked beers could not be loaded. Check your connection and try again."}
              </AppText>
              <Button
                label="Retry"
                accessibilityLabel={
                  selection === "tried"
                    ? "Retry loading tried beers"
                    : "Retry loading liked beers"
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
                  name={
                    selection === "tried" ? "book-outline" : "heart-outline"
                  }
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
                  : "Your likes live here"}
              </AppText>
              <AppText variant="body" color="textSecondary" align="center">
                {selection === "tried"
                  ? "Find a beer you’ve enjoyed and add the first entry to your collection."
                  : "Like a beer to keep it here for next time."}
              </AppText>
              <Button
                label="Explore beers"
                accessibilityLabel="Explore beers to add to your passport"
                variant="highlight"
                onPress={() =>
                  navigation.navigate("DiscoverTab", {
                    screen: "SearchBeers",
                    pop: true,
                  })
                }
                style={styles.exploreButton}
              />
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

function SegmentButton({
  label,
  icon,
  count,
  selected,
  onPress,
}: {
  label: string;
  icon: "book-outline" | "heart";
  count?: number;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.segmentButton,
        {
          backgroundColor: selected ? theme.colors.highlight : "transparent",
          borderColor: selected
            ? theme.colors.accentEarnedLine
            : theme.colors.borderMuted,
        },
        { opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <Ionicons
        name={icon}
        size={17}
        color={
          selected ? theme.colors.accentEarned : theme.colors.textSecondary
        }
      />
      <AppText
        variant="bodySmall"
        color={selected ? "highlightText" : "textSecondary"}
        weight="semibold"
        style={styles.segmentLabel}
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
          <AppText variant="title" color="title" weight="bold">
            {beer.name.slice(0, 1).toUpperCase()}
          </AppText>
        </View>
        <View style={styles.beerCopy}>
          <AppText variant="body" color="title" weight="semibold">
            {beer.name}
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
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
  content: { alignItems: "center", paddingTop: 12, paddingBottom: 28 },
  page: { width: "100%", maxWidth: 760, paddingHorizontal: 20 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  title: { flex: 1 },
  plane: { width: 76, height: 76 },
  collections: { paddingTop: 12, paddingBottom: 24 },
  beers: { gap: 12 },
  segment: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 8,
  },
  segmentButton: {
    alignItems: "center",
    alignContent: "center",
    borderRadius: 28,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    borderWidth: 1,
  },
  segmentLabel: { flexShrink: 1, textAlign: "center" },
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
