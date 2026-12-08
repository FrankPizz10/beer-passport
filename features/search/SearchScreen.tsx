import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { SearchBeersProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import type {
  BeverageSummary,
  DiscoveryBrowse,
} from "../../api/schemas/discovery";
import { analytics } from "../../analytics";
import { useTheme } from "../../theme/ThemeProvider";
import { useDiscoveryBrowse, useDiscoverySearch } from "./discoveryHooks";

const SearchScreen = (props: SearchBeersProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const browse = useDiscoveryBrowse();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [categoryId, setCategoryId] = useState<number>();
  const [styleId, setStyleId] = useState<number>();
  const searchWasEmptyRef = useRef(true);
  const search = useDiscoverySearch(debouncedQuery, { categoryId, styleId });
  const shelves = browse.data?.shelves ?? [];
  const categoryShelf = shelves.find((shelf) => shelf.id === "by_category");
  const styleShelf = shelves.find((shelf) => shelf.id === "styles_to_explore");
  const breweryShelf = shelves.find(
    (shelf) => shelf.id === "popular_breweries",
  );
  const newestShelf = shelves.find((shelf) => shelf.id === "newest_additions");
  const categories =
    categoryShelf?.id === "by_category" ? categoryShelf.items : [];
  const exploreStyles =
    styleShelf?.id === "styles_to_explore" ? styleShelf.items : [];
  const breweries =
    breweryShelf?.id === "popular_breweries" ? breweryShelf.items : [];
  const newest =
    newestShelf?.id === "newest_additions" ? newestShelf.items : [];
  const results = search.data?.pages.flatMap((page) => page.results) ?? [];
  const isBrowsing =
    searchInput.trim().length === 0 &&
    categoryId === undefined &&
    styleId === undefined;

  useEffect(() => {
    const timeout = setTimeout(
      () => setDebouncedQuery(searchInput.trim()),
      240,
    );
    return () => clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    if (searchInput.length > 0 && searchWasEmptyRef.current) {
      searchWasEmptyRef.current = false;
      analytics.log("search_performed");
    } else if (searchInput.length === 0) {
      searchWasEmptyRef.current = true;
    }
  }, [searchInput]);

  const openBeer = (beerId: number) =>
    navigation.navigate("Beer", { beer_id: beerId });
  const openBrewery = (breweryId: number) =>
    navigation.navigate("Brewery", { brewery_id: breweryId });
  const selectCategory = (id?: number) => {
    setCategoryId(id);
    setStyleId(undefined);
  };
  const selectStyle = (id?: number) => {
    setStyleId(id);
    setCategoryId(undefined);
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: theme.spacing.xl,
            paddingTop: theme.spacing.lg,
            paddingBottom: theme.spacing.xxxxl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headingBlock}>
          <AppText variant="bodySmall" color="textSecondary" weight="semibold">
            THE BEER PASSPORT
          </AppText>
          <AppText
            variant="display"
            color="title"
            accessibilityRole="header"
            style={styles.title}
          >
            Discover
          </AppText>
          <AppText variant="body" color="textSecondary" style={styles.subtitle}>
            Find a new favorite by beer, brewery, or style.
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Browse all available collections"
          onPress={() => navigation.navigate("AllCollections")}
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          <Card
            color="surfaceMuted"
            elevation="none"
            radius="lg"
            padding="lg"
            style={[
              styles.collectionsEntry,
              { borderColor: theme.colors.borderMuted },
            ]}
          >
            <View
              style={[
                styles.collectionsEntryIcon,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <Ionicons
                name="map-outline"
                size={21}
                color={theme.colors.highlight}
              />
            </View>
            <View style={styles.collectionsEntryCopy}>
              <AppText variant="body" color="title" weight="semibold">
                Explore collections
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                Browse every available collection
              </AppText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={19}
              color={theme.colors.textSecondary}
            />
          </Card>
        </Pressable>

        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.borderMuted,
            },
          ]}
        >
          <Ionicons
            name="search"
            size={20}
            color={theme.colors.textSecondary}
          />
          <TextInput
            accessibilityLabel="Search beers, breweries, and styles"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearchInput}
            onSubmitEditing={() => Keyboard.dismiss()}
            placeholder="Try a name, brewery, or style"
            placeholderTextColor={theme.colors.inputPlaceholder}
            returnKeyType="search"
            style={[styles.searchInput, { color: theme.colors.textPrimary }]}
            value={searchInput}
            maxFontSizeMultiplier={1.3}
          />
          {searchInput.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={10}
              onPress={() => {
                setSearchInput("");
                Keyboard.dismiss();
              }}
            >
              <Ionicons
                name="close-circle"
                size={20}
                color={theme.colors.textSecondary}
              />
            </Pressable>
          )}
        </View>

        <View style={styles.filterHeading}>
          <AppText variant="bodySmall" color="textSecondary" weight="semibold">
            BROWSE BY CATEGORY
          </AppText>
          {(categoryId !== undefined || styleId !== undefined) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear category and style filter"
              onPress={() => {
                selectCategory(undefined);
                setSearchInput("");
              }}
            >
              <AppText variant="bodySmall" color="title" weight="semibold">
                Clear
              </AppText>
            </Pressable>
          )}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <FilterChip
            label="All"
            selected={isBrowsing}
            onPress={() => {
              selectCategory(undefined);
              setSearchInput("");
            }}
          />
          {categories.map((item) =>
            item.id === null ? null : (
              <FilterChip
                key={"category-" + item.id}
                label={item.name}
                selected={categoryId === item.id}
                onPress={() =>
                  selectCategory(
                    categoryId === item.id ? undefined : (item.id ?? undefined),
                  )
                }
              />
            ),
          )}
        </ScrollView>

        {isBrowsing ? (
          <BrowseContent
            browsePending={browse.isPending}
            browseError={browse.isError}
            onRetry={() => void browse.refetch()}
            styles={styles}
            theme={theme}
            breweries={breweries}
            styleItems={exploreStyles}
            newest={newest}
            onBreweryPress={openBrewery}
            onBeerPress={openBeer}
            onStylePress={selectStyle}
            selectedStyleId={styleId}
          />
        ) : (
          <View style={styles.resultsBlock}>
            {search.isPending ? (
              <View style={styles.status}>
                <ActivityIndicator
                  color={theme.colors.highlight}
                  size="large"
                />
                <AppText
                  variant="bodySmall"
                  color="textSecondary"
                  style={styles.statusText}
                >
                  Finding your match…
                </AppText>
              </View>
            ) : search.isError ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.messageCard}
              >
                <AppText
                  variant="title"
                  color="title"
                  accessibilityRole="header"
                >
                  Search is taking a break
                </AppText>
                <AppText
                  variant="body"
                  color="textSecondary"
                  style={styles.messageCopy}
                >
                  Check your connection and try again.
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry beer search"
                  variant="highlight"
                  onPress={() => void search.refetch()}
                  style={styles.retryButton}
                />
              </Card>
            ) : results.length === 0 ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.messageCard}
              >
                <Ionicons
                  name="search-outline"
                  size={28}
                  color={theme.colors.highlight}
                />
                <AppText
                  variant="title"
                  color="title"
                  accessibilityRole="header"
                  style={styles.messageTitle}
                >
                  No matches yet
                </AppText>
                <AppText
                  variant="body"
                  color="textSecondary"
                  style={styles.messageCopy}
                >
                  Try a shorter name or explore a different category.
                </AppText>
              </Card>
            ) : (
              <>
                <View style={styles.resultHeading}>
                  <AppText
                    variant="title"
                    color="title"
                    accessibilityRole="header"
                  >
                    {categoryId !== undefined
                      ? "In this category"
                      : styleId !== undefined
                        ? "In this style"
                        : "Search results"}
                  </AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    {search.data?.pages[0]?.pagination.total_results ??
                      results.length}{" "}
                    beers
                  </AppText>
                </View>
                {results.map((beer) => (
                  <BeerResultCard
                    key={beer.id}
                    beer={beer}
                    onPress={() => openBeer(beer.id)}
                  />
                ))}
                {search.hasNextPage && (
                  <Button
                    label={search.isFetchingNextPage ? "Loading…" : "Show more"}
                    accessibilityLabel="Load more beer search results"
                    variant="ghost"
                    loading={search.isFetchingNextPage}
                    onPress={() => void search.fetchNextPage()}
                    style={styles.loadMore}
                  />
                )}
              </>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

function BrowseContent({
  browsePending,
  browseError,
  onRetry,
  styles: screenStyles,
  theme,
  breweries,
  styleItems,
  newest,
  onBreweryPress,
  onBeerPress,
  onStylePress,
  selectedStyleId,
}: {
  browsePending: boolean;
  browseError: boolean;
  onRetry: () => void;
  styles: typeof styles;
  theme: ReturnType<typeof useTheme>;
  breweries: Extract<
    DiscoveryBrowse["shelves"][number],
    { id: "popular_breweries" }
  >["items"];
  styleItems: Extract<
    DiscoveryBrowse["shelves"][number],
    { id: "styles_to_explore" }
  >["items"];
  newest: BeverageSummary[];
  onBreweryPress: (id: number) => void;
  onBeerPress: (id: number) => void;
  onStylePress: (id?: number) => void;
  selectedStyleId?: number;
}) {
  if (browsePending) {
    return (
      <View style={screenStyles.status}>
        <ActivityIndicator color={theme.colors.highlight} size="large" />
      </View>
    );
  }
  if (browseError) {
    return (
      <Card
        color="surfaceMuted"
        elevation="none"
        radius="lg"
        padding="xxl"
        style={screenStyles.messageCard}
      >
        <AppText variant="body" color="textSecondary">
          We could not load the catalog.
        </AppText>
        <Button
          label="Try again"
          accessibilityLabel="Retry loading the catalog"
          variant="highlight"
          onPress={onRetry}
          style={screenStyles.retryButton}
        />
      </Card>
    );
  }
  return (
    <View>
      {styleItems.length > 0 && (
        <View style={screenStyles.browseSection}>
          <AppText variant="title" color="title" accessibilityRole="header">
            Styles to explore
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={screenStyles.shelfRow}
          >
            {styleItems.map((item) =>
              item.id === null ? null : (
                <FilterChip
                  key={"style-" + item.id}
                  label={item.name}
                  selected={selectedStyleId === item.id}
                  onPress={() =>
                    onStylePress(
                      selectedStyleId === item.id
                        ? undefined
                        : (item.id ?? undefined),
                    )
                  }
                />
              ),
            )}
          </ScrollView>
        </View>
      )}
      {breweries.length > 0 && (
        <View style={screenStyles.browseSection}>
          <AppText variant="title" color="title" accessibilityRole="header">
            Popular breweries
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={screenStyles.shelfRow}
          >
            {breweries.map((item) => {
              if (item.id === null) return null;
              const breweryId = item.id;
              return (
                <Pressable
                  key={"brewery-" + breweryId}
                  accessibilityRole="button"
                  accessibilityLabel={"Browse " + item.name}
                  onPress={() => onBreweryPress(breweryId)}
                >
                  <Card
                    color="surfaceMuted"
                    elevation="none"
                    radius="lg"
                    padding="lg"
                    style={screenStyles.breweryCard}
                  >
                    <Ionicons
                      name="business-outline"
                      size={20}
                      color={theme.colors.highlight}
                    />
                    <AppText
                      variant="bodySmall"
                      color="title"
                      weight="semibold"
                      style={screenStyles.breweryName}
                    >
                      {item.name}
                    </AppText>
                    <AppText variant="bodySmall" color="textSecondary">
                      {item.beer_count} beers
                    </AppText>
                  </Card>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
      {newest.length > 0 && (
        <View style={screenStyles.browseSection}>
          <AppText variant="title" color="title" accessibilityRole="header">
            Fresh in the catalog
          </AppText>
          {newest.map((beer) => (
            <BeerResultCard
              key={beer.id}
              beer={beer}
              onPress={() => onBeerPress(beer.id)}
            />
          ))}
        </View>
      )}
      {styleItems.length === 0 &&
        breweries.length === 0 &&
        newest.length === 0 && (
          <Card
            color="surfaceMuted"
            elevation="none"
            radius="lg"
            padding="xxl"
            style={screenStyles.messageCard}
          >
            <AppText variant="body" color="textSecondary">
              Start with a search to find your next favorite.
            </AppText>
          </Card>
        )}
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected
            ? theme.colors.highlight
            : theme.colors.surface,
          borderColor: selected
            ? theme.colors.highlight
            : theme.colors.borderMuted,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <AppText
        variant="bodySmall"
        color={selected ? "highlightText" : "textPrimary"}
        weight="semibold"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function BeerResultCard({
  beer,
  onPress,
}: {
  beer: BeverageSummary;
  onPress: () => void;
}) {
  const theme = useTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const imageUri =
    beer.image_url?.startsWith("https://") ||
    beer.image_url?.startsWith("http://")
      ? beer.image_url
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={"View " + beer.name}
      onPress={onPress}
      style={({ pressed }) => [
        styles.resultPressable,
        { opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="md"
        style={[styles.resultCard, { borderColor: theme.colors.borderMuted }]}
      >
        <View
          style={[
            styles.beerArt,
            { backgroundColor: theme.colors.surfaceMuted },
          ]}
        >
          {imageUri && !imageFailed ? (
            <Image
              source={{ uri: imageUri }}
              onError={() => setImageFailed(true)}
              resizeMode="cover"
              style={styles.beerImage}
            />
          ) : (
            <>
              <AppText variant="title" color="highlight" weight="bold">
                {beer.name.slice(0, 1).toUpperCase()}
              </AppText>
              <Ionicons
                name="beer-outline"
                size={15}
                color={theme.colors.accentEarned}
              />
            </>
          )}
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
            {beer.brewery?.name ??
              beer.style?.name ??
              beer.category?.name ??
              "Independent"}
          </AppText>
          {beer.style?.name && (
            <AppText
              variant="bodySmall"
              color="textSecondary"
              numberOfLines={1}
            >
              {beer.style.name}
            </AppText>
          )}
        </View>
        {beer.abv !== null && (
          <View
            style={[
              styles.abvPill,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <AppText variant="bodySmall" color="textPrimary" weight="semibold">
              {beer.abv}%
            </AppText>
          </View>
        )}
        <Ionicons
          name="chevron-forward"
          size={19}
          color={theme.colors.textSecondary}
        />
      </Card>
    </Pressable>
  );
}

export default SearchScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flexGrow: 1 },
  headingBlock: { marginBottom: 18 },
  title: { marginTop: 4 },
  subtitle: { marginTop: 4 },
  collectionsEntry: {
    alignItems: "center",
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 20,
  },
  collectionsEntryIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  collectionsEntryCopy: { flex: 1, gap: 2 },
  searchBox: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 54,
    paddingHorizontal: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    marginLeft: 10,
    minHeight: 52,
    paddingVertical: 10,
  },
  filterHeading: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 24,
    marginBottom: 10,
  },
  chipRow: { gap: 8, paddingBottom: 4 },
  chip: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: 15,
  },
  resultsBlock: { marginTop: 23 },
  resultHeading: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  resultPressable: { marginBottom: 10 },
  resultCard: {
    alignItems: "center",
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
  },
  beerArt: {
    alignItems: "center",
    borderRadius: 10,
    height: 68,
    justifyContent: "center",
    overflow: "hidden",
    width: 58,
  },
  beerImage: { height: "100%", width: "100%" },
  beerCopy: { flex: 1, gap: 3 },
  abvPill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  status: { alignItems: "center", justifyContent: "center", minHeight: 120 },
  statusText: { marginTop: 12 },
  messageCard: { alignItems: "flex-start", marginTop: 12 },
  messageTitle: { marginTop: 10 },
  messageCopy: { marginTop: 6 },
  retryButton: { alignSelf: "flex-start", marginTop: 14 },
  loadMore: { marginTop: 8 },
  browseSection: { marginTop: 26 },
  shelfRow: { gap: 10, paddingTop: 12, paddingBottom: 4 },
  breweryCard: { minHeight: 108, width: 160 },
  breweryName: { marginTop: 8, marginBottom: 2 },
});
