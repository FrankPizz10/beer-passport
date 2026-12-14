import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { SearchBeersProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import type {
  BeverageSummary,
  BreweryShelf,
} from "../../api/schemas/discovery";
import { analytics } from "../../analytics";
import { useTheme } from "../../theme/ThemeProvider";
import { useDiscoveryBrowse, useDiscoverySearch } from "./discoveryHooks";

const standardPint = require("../../assets/beer-detail/standard-pint.png");
const newestPreviewCount = 3;

const SearchScreen = (props: SearchBeersProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const browse = useDiscoveryBrowse();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [categoryId, setCategoryId] = useState<number>();
  const [styleId, setStyleId] = useState<number>();
  const [showAllNewest, setShowAllNewest] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const styleOffset = useRef(0);
  const breweryOffset = useRef(0);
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
  const clearSearch = () => {
    setSearchInput("");
    setDebouncedQuery("");
  };
  const clearFilters = () => {
    setCategoryId(undefined);
    setStyleId(undefined);
    clearSearch();
  };
  const selectCategory = (id?: number) => {
    setCategoryId(id);
    setStyleId(undefined);
  };
  const selectStyle = (id?: number) => {
    setStyleId(id);
    setCategoryId(undefined);
  };

  const categoryFilters =
    categories.length > 0 || categoryId !== undefined ? (
      <View style={styles.section}>
        <SectionHeading>Browse by category</SectionHeading>
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <FilterChip
            label="All"
            selected={isBrowsing}
            onPress={clearFilters}
          />
          {categories.map(({ id, name }) =>
            id === null ? null : (
              <FilterChip
                key={id}
                label={name}
                selected={categoryId === id}
                onPress={() =>
                  selectCategory(categoryId === id ? undefined : id)
                }
              />
            ),
          )}
        </ScrollView>
      </View>
    ) : null;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      <ScrollView
        ref={scrollRef}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: theme.spacing.xxl,
            paddingTop: theme.spacing.lg,
            paddingBottom: theme.spacing.xxxxl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <AppText
          variant="display"
          color="title"
          accessibilityRole="header"
          style={styles.title}
        >
          Discover
        </AppText>

        <View
          style={[
            styles.searchBox,
            {
              borderColor: theme.colors.inputBorder,
            },
          ]}
        >
          <Ionicons name="search" size={20} color={theme.colors.title} />
          <TextInput
            accessibilityLabel="Search beers, breweries, and styles"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearchInput}
            onSubmitEditing={() => Keyboard.dismiss()}
            placeholder="Beer, brewery, or style"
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
                clearSearch();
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

        {exploreStyles.length > 0 && (
          <View
            style={styles.section}
            onLayout={({ nativeEvent }) => {
              styleOffset.current = nativeEvent.layout.y;
            }}
          >
            <SectionHeading>Browse by style</SectionHeading>
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {exploreStyles.map(({ id, name }) =>
                id === null ? null : (
                  <FilterChip
                    key={id}
                    label={name}
                    selected={styleId === id}
                    onPress={() => selectStyle(styleId === id ? undefined : id)}
                  />
                ),
              )}
            </ScrollView>
          </View>
        )}

        {(categoryId !== undefined || styleId !== undefined) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear category and style filter"
            onPress={clearFilters}
            style={styles.clearFilters}
          >
            <AppText variant="bodySmall" color="title" weight="semibold">
              Clear filters
            </AppText>
          </Pressable>
        )}

        {isBrowsing ? (
          <>
            {browse.isPending ? (
              <View style={styles.status} accessibilityLabel="Loading catalog">
                <ActivityIndicator
                  color={theme.colors.highlight}
                  size="large"
                />
              </View>
            ) : browse.isError ? (
              <Card
                color="surfaceMuted"
                elevation="none"
                radius="lg"
                padding="xxl"
                style={styles.messageCard}
              >
                <AppText variant="body" color="textSecondary">
                  We could not load the catalog.
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry loading the catalog"
                  variant="highlight"
                  onPress={() => void browse.refetch()}
                  style={styles.retryButton}
                />
              </Card>
            ) : newest.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionWithAction}>
                  <SectionHeading>Fresh in the catalog</SectionHeading>
                  {newest.length > newestPreviewCount && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        showAllNewest
                          ? "Show fewer new additions"
                          : "Show all new additions"
                      }
                      accessibilityState={{ expanded: showAllNewest }}
                      onPress={() => setShowAllNewest(!showAllNewest)}
                      style={styles.sectionAction}
                    >
                      <AppText
                        variant="bodySmall"
                        color="title"
                        weight="semibold"
                      >
                        {showAllNewest ? "Show fewer" : "See all"}
                      </AppText>
                    </Pressable>
                  )}
                </View>
                {(showAllNewest
                  ? newest
                  : newest.slice(0, newestPreviewCount)
                ).map((beer) => (
                  <BeerResultRow
                    key={beer.id}
                    beer={beer}
                    onPress={() => openBeer(beer.id)}
                  />
                ))}
              </View>
            ) : (
              exploreStyles.length === 0 &&
              breweries.length === 0 && (
                <AppText
                  variant="body"
                  color="textSecondary"
                  style={styles.section}
                >
                  Start with a search to find your next favorite.
                </AppText>
              )
            )}

            <View style={styles.section}>
              <SectionHeading>Browse more</SectionHeading>
              <View style={styles.shortcuts}>
                {breweries.some(({ id }) => id !== null) && (
                  <BrowseShortcut
                    icon="office-building-outline"
                    label="Breweries"
                    onPress={() =>
                      scrollRef.current?.scrollTo({ y: breweryOffset.current })
                    }
                  />
                )}
                {exploreStyles.some(({ id }) => id !== null) && (
                  <BrowseShortcut
                    icon="hops"
                    label="Styles"
                    onPress={() =>
                      scrollRef.current?.scrollTo({ y: styleOffset.current })
                    }
                  />
                )}
                <BrowseShortcut
                  icon="terrain"
                  label="Collections"
                  accessibilityLabel="Browse all available collections"
                  onPress={() => navigation.navigate("AllCollections")}
                />
              </View>
            </View>

            {breweries.length > 0 && (
              <View
                style={styles.section}
                onLayout={({ nativeEvent }) => {
                  breweryOffset.current = nativeEvent.layout.y;
                }}
              >
                <BreweryShelfRow
                  breweries={breweries}
                  onBreweryPress={openBrewery}
                />
              </View>
            )}
            {categoryFilters}
          </>
        ) : (
          <>
            {categoryFilters}
            <View style={styles.resultsBlock}>
              {searchInput.trim() !== debouncedQuery || search.isPending ? (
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
                    <SectionHeading>
                      {categoryId !== undefined
                        ? "In this category"
                        : styleId !== undefined
                          ? "In this style"
                          : "Search results"}
                    </SectionHeading>
                    <AppText variant="bodySmall" color="textSecondary">
                      {search.data?.pages[0]?.pagination.total_results ??
                        results.length}{" "}
                      beers
                    </AppText>
                  </View>
                  {results.map((beer) => (
                    <BeerResultRow
                      key={beer.id}
                      beer={beer}
                      showDetails
                      onPress={() => openBeer(beer.id)}
                    />
                  ))}
                  {search.hasNextPage && (
                    <Button
                      label={
                        search.isFetchingNextPage ? "Loading…" : "Show more"
                      }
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
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <AppText
      variant="title"
      color="title"
      accessibilityRole="header"
      style={styles.sectionTitle}
    >
      {children}
    </AppText>
  );
}

function BrowseShortcut({
  icon,
  label,
  accessibilityLabel = "Browse " + label.toLowerCase(),
  onPress,
}: {
  icon: "office-building-outline" | "hops" | "terrain";
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.shortcut,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderMuted,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={icon}
        color={colors.accentEarnedLine}
        size={30}
      />
      <AppText
        variant="bodySmall"
        color="title"
        weight="semibold"
        align="center"
        style={styles.shortcutLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function BreweryShelfRow({
  breweries,
  onBreweryPress,
}: {
  breweries: BreweryShelf["items"];
  onBreweryPress: (id: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <>
      <SectionHeading>Popular breweries</SectionHeading>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {breweries.map(({ id, name, beer_count }) =>
          id === null ? null : (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={"Browse " + name}
              onPress={() => onBreweryPress(id)}
              style={({ pressed }) => [
                styles.breweryCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderMuted,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="office-building-outline"
                color={colors.accentEarnedLine}
                size={22}
              />
              <AppText variant="bodySmall" color="title" weight="semibold">
                {name}
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                {beer_count} beers
              </AppText>
            </Pressable>
          ),
        )}
      </ScrollView>
    </>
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
            : theme.colors.background,
          borderColor: selected
            ? theme.colors.accentEarnedLine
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

function BeerResultRow({
  beer,
  onPress,
  showDetails = false,
}: {
  beer: BeverageSummary;
  onPress: () => void;
  showDetails?: boolean;
}) {
  const { colors } = useTheme();
  const brewery = beer.brewery?.name;
  const style = beer.style?.name;
  const primaryMetadata = brewery ?? style ?? beer.category?.name;
  const details = [
    brewery ? style : undefined,
    beer.abv === null ? undefined : beer.abv + "% ABV",
  ]
    .filter(Boolean)
    .join(" · ");
  const imageUri = /^https?:\/\//.test(beer.image_url ?? "")
    ? beer.image_url
    : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={"View " + beer.name}
      onPress={onPress}
      style={({ pressed }) => [
        styles.resultRow,
        { borderBottomColor: colors.divider, opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <View style={styles.beerCopy}>
        <AppText
          variant="body"
          color="title"
          weight="semibold"
          numberOfLines={2}
        >
          {beer.name}
        </AppText>
        {primaryMetadata && (
          <AppText variant="bodySmall" color="textSecondary">
            {primaryMetadata}
          </AppText>
        )}
        {showDetails && details.length > 0 && (
          <AppText variant="bodySmall" color="textSecondary">
            {details}
          </AppText>
        )}
      </View>
      <BeerArtwork key={imageUri} uri={imageUri} />
    </Pressable>
  );
}

function BeerArtwork({ uri }: { uri: string | null }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showRemote = uri !== null && !imageFailed;
  return (
    <Image
      accessible={false}
      source={showRemote ? { uri } : standardPint}
      onError={showRemote ? () => setImageFailed(true) : undefined}
      resizeMode={showRemote ? "contain" : "cover"}
      style={styles.beerImage}
    />
  );
}

export default SearchScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flexGrow: 1 },
  title: {
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
    fontSize: 38,
    marginBottom: 16,
  },
  searchBox: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 52,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    marginLeft: 10,
    minHeight: 50,
    paddingVertical: 9,
  },
  section: { marginTop: 20 },
  sectionTitle: { flexShrink: 1, fontSize: 20 },
  sectionWithAction: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  sectionAction: { justifyContent: "center", minHeight: 44 },
  clearFilters: {
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: 44,
  },
  chipRow: { gap: 8, paddingTop: 10 },
  chip: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  resultsBlock: { marginTop: 20 },
  resultHeading: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    marginBottom: 4,
  },
  resultRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    minHeight: 72,
    paddingVertical: 8,
    paddingRight: 6,
  },
  beerCopy: { flex: 1, gap: 1 },
  beerImage: { borderRadius: 5, height: 55, width: 41 },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  shortcut: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    flexBasis: 85,
    gap: 4,
    justifyContent: "center",
    minHeight: 86,
    paddingHorizontal: 5,
    paddingVertical: 10,
  },
  shortcutLabel: { width: "100%" },
  breweryCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
    minHeight: 90,
    padding: 12,
    width: 152,
  },
  status: { alignItems: "center", justifyContent: "center", minHeight: 120 },
  statusText: { marginTop: 12 },
  messageCard: { alignItems: "flex-start", marginTop: 12 },
  messageTitle: { marginTop: 10 },
  messageCopy: { marginTop: 6 },
  retryButton: { alignSelf: "flex-start", marginTop: 14 },
  loadMore: { marginTop: 8 },
});
