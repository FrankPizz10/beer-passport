import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { SearchBeersProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import type {
  BeverageSummary,
  BreweryShelf,
  StyleShelf,
} from "../../api/schemas/discovery";
import { analytics } from "../../analytics";
import { useTheme } from "../../theme/ThemeProvider";
import { useDiscoveryBrowse, useDiscoverySearch } from "./discoveryHooks";
import { HomeArtwork } from "../home/HomeArtwork";
import { useUnreadNotifications } from "../social/notificationHooks";
import { DiscoverArtwork } from "./DiscoverArtwork";
import { DiscoverCollections } from "./DiscoverCollections";

const newestPreviewCount = 3;

type StyleItem = StyleShelf["items"][number];

const preferredStyleFamilies = [
  ["ipa", /\b(?:ipa|india pale ale)\b/i],
  ["lager", /\blager\b/i],
  ["stout", /\bstout\b/i],
  ["sour", /\bsour\b/i],
  ["pale ale", /\bpale ale\b/i],
  ["pilsner", /\bpils(?:ner|ener)?\b/i],
  ["wheat", /\bwheat\b/i],
  ["porter", /\bporter\b/i],
] as const;

const styleAliases = new Map([
  ["American-Style Pale Ale", "American Pale Ale"],
  ["American-Style India Pale Ale", "American IPA"],
]);

function prioritizeStyles(items: StyleItem[]) {
  const options = items.filter(({ id }) => id !== null);
  const preferred = new Set<StyleItem>();
  const miscellaneous = /^(?:other|miscellaneous|unclassified)(?:\b|$)/i;
  for (const [name, pattern] of preferredStyleFamilies) {
    const exact = options.find(
      (item) => item.name.trim().toLowerCase() === name,
    );
    const representative =
      exact ??
      options.find(
        (item) =>
          !preferred.has(item) &&
          !miscellaneous.test(item.name) &&
          pattern.test(item.name) &&
          (name !== "pale ale" || !/\bindia pale ale\b/i.test(item.name)),
      );
    if (representative) preferred.add(representative);
  }

  return [
    ...preferred,
    ...options.filter(
      (item) => !preferred.has(item) && !miscellaneous.test(item.name),
    ),
    ...options.filter((item) => miscellaneous.test(item.name)),
  ];
}

const SearchScreen = (props: SearchBeersProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const isFocused = useIsFocused();
  const { width, fontScale } = useWindowDimensions();
  const unread = useUnreadNotifications().data?.unViewedCount ?? 0;
  const stacked = width < 340 || fontScale > 1.4;
  const browse = useDiscoveryBrowse();
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [categoryId, setCategoryId] = useState<number>();
  const [styleId, setStyleId] = useState<number>();
  const [sortByName, setSortByName] = useState(false);
  const [showAllNewest, setShowAllNewest] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [expandedBrowse, setExpandedBrowse] = useState<
    "breweries" | "styles"
  >();
  const scrollOffset = useRef(0);
  const returnScrollOffset = useRef<number | undefined>(undefined);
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
    styleShelf?.id === "styles_to_explore"
      ? prioritizeStyles(styleShelf.items)
      : [];
  const breweries =
    breweryShelf?.id === "popular_breweries" ? breweryShelf.items : [];
  const newest =
    newestShelf?.id === "newest_additions" ? newestShelf.items : [];
  const results = search.data?.pages.flatMap((page) => page.results) ?? [];
  const orderedResults = sortByName
    ? [...results].sort((first, second) =>
        first.name.localeCompare(second.name, undefined, {
          sensitivity: "base",
        }),
      )
    : results;
  const isBrowsing =
    searchInput.trim().length === 0 &&
    categoryId === undefined &&
    styleId === undefined;

  useEffect(() => {
    if (searchInput.trim() === debouncedQuery) return;
    const timeout = setTimeout(
      () => setDebouncedQuery(searchInput.trim()),
      240,
    );
    return () => clearTimeout(timeout);
  }, [searchInput, debouncedQuery]);

  useEffect(() => {
    if (searchInput.length > 0 && searchWasEmptyRef.current) {
      searchWasEmptyRef.current = false;
      analytics.log("search_performed");
    } else if (searchInput.length === 0) {
      searchWasEmptyRef.current = true;
    }
  }, [searchInput]);

  useEffect(() => {
    if (!isFocused) {
      returnScrollOffset.current ??= scrollOffset.current;
    }
  }, [isFocused]);

  useEffect(() => {
    // Restore once the native stack has finished uncovering the tab.
    return navigation.addListener("transitionEnd", ({ data }) => {
      if (data.closing || !navigation.isFocused()) return;
      const offset = returnScrollOffset.current;
      if (offset === undefined) return;
      returnScrollOffset.current = undefined;
      scrollRef.current?.scrollTo({ y: offset, animated: false });
    });
  }, [navigation]);

  const openBeer = (beerId: number) => {
    returnScrollOffset.current = scrollOffset.current;
    navigation.navigate("Beer", { beer_id: beerId });
  };
  const openBrewery = (breweryId: number) => {
    returnScrollOffset.current = scrollOffset.current;
    navigation.navigate("Brewery", { brewery_id: breweryId });
  };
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

  const toggleBrowse = (section: "breweries" | "styles") => {
    setExpandedBrowse(expandedBrowse === section ? undefined : section);
  };
  const showResultsFromBrowse = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const renderStyleChips = (inline = false) =>
    exploreStyles.map(({ id, name }) =>
      id === null ? null : (
        <FilterChip
          key={id}
          label={styleAliases.get(name) ?? name}
          accessibilityLabel={name}
          selected={styleId === id}
          onPress={() => {
            selectStyle(styleId === id ? undefined : id);
            if (inline) showResultsFromBrowse();
          }}
        />
      ),
    );

  const categoryChips = (inline: boolean) => (
    <>
      <FilterChip label="All" selected={isBrowsing} onPress={clearFilters} />
      {categories.map(({ id, name }) =>
        id === null ? null : (
          <FilterChip
            key={id}
            label={name}
            selected={categoryId === id}
            onPress={() => {
              selectCategory(categoryId === id ? undefined : id);
              if (inline) showResultsFromBrowse();
            }}
          />
        ),
      )}
    </>
  );

  const categoryFilters = (inline = false) =>
    categories.length > 0 || categoryId !== undefined ? (
      <View style={styles.section}>
        <SectionHeading>Browse by category</SectionHeading>
        {inline ? (
          <View style={styles.wrappingChips}>{categoryChips(true)}</View>
        ) : (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {categoryChips(false)}
          </ScrollView>
        )}
      </View>
    ) : null;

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
        ref={scrollRef}
        onScroll={({ nativeEvent }) => {
          if (isFocused) scrollOffset.current = nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.page,
            {
              paddingHorizontal: theme.spacing.xxl,
              paddingTop: theme.spacing.lg,
              paddingBottom: theme.spacing.xxl,
            },
          ]}
        >
          <View style={[styles.header, stacked && styles.headerStack]}>
            <View style={styles.brand}>
              <HomeArtwork name="compass" size={44} />
              <AppText
                variant="display"
                color="title"
                accessibilityRole="header"
                style={{
                  fontFamily: theme.fontFamilies.display,
                  fontWeight: "normal",
                  flexShrink: 1,
                }}
              >
                Discover
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
              }
              onPress={() =>
                navigation.navigate("ActivityTab", {
                  screen: "Notifications",
                  pop: true,
                })
              }
              style={({ pressed }) => [
                styles.bell,
                {
                  borderColor: theme.colors.borderMuted,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <DiscoverArtwork name="bell" size={32} />
              {unread > 0 && (
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: theme.colors.accentEarnedLine },
                  ]}
                />
              )}
            </Pressable>
          </View>

          <View
            style={[
              styles.searchBox,
              {
                borderColor: searchFocused
                  ? theme.colors.accentEarnedLine
                  : theme.colors.inputBorder,
                backgroundColor: theme.colors.surface,
              },
            ]}
          >
            <DiscoverArtwork name="search" size={30} />
            <TextInput
              accessibilityLabel="Search beers, breweries, and styles"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setSearchInput}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onSubmitEditing={() => Keyboard.dismiss()}
              placeholder="Search beers, breweries, styles"
              placeholderTextColor={theme.colors.inputPlaceholder}
              returnKeyType="search"
              style={[styles.searchInput, { color: theme.colors.textPrimary }]}
              value={searchInput}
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
            <View style={styles.filters}>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <FilterChip
                  label="All"
                  selected={styleId === undefined && categoryId === undefined}
                  onPress={() => {
                    setStyleId(undefined);
                    setCategoryId(undefined);
                  }}
                />
                {renderStyleChips()}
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
              {browse.isPending && !browse.isPaused ? (
                <View
                  style={styles.status}
                  accessibilityLabel="Loading catalog"
                >
                  <ActivityIndicator
                    color={theme.colors.highlight}
                    size="large"
                  />
                </View>
              ) : browse.isError || (browse.isPaused && !browse.data) ? (
                <Card
                  color="surfaceMuted"
                  elevation="none"
                  radius="lg"
                  padding="xxl"
                  style={styles.messageCard}
                >
                  <AppText variant="body" color="textSecondary">
                    {browse.isPaused
                      ? "The catalog is waiting for a connection. Reconnect and try again."
                      : "We could not load the catalog."}
                  </AppText>
                  <Button
                    label="Try again"
                    accessibilityLabel="Retry loading the catalog"
                    variant="highlight"
                    onPress={() => void browse.refetch()}
                    style={styles.retryButton}
                  />
                </Card>
              ) : null}

              {!browse.isPending &&
                !browse.isError &&
                !(browse.isPaused && !browse.data) && (
                  <>
                    {breweries.some(({ id }) => id !== null) && (
                      <View style={styles.section}>
                        <View style={styles.sectionWithAction}>
                          <SectionHeading>Browse breweries</SectionHeading>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Browse breweries"
                            onPress={() => toggleBrowse("breweries")}
                            style={styles.sectionAction}
                          >
                            <AppText color="accentEarnedLine" weight="semibold">
                              {expandedBrowse === "breweries"
                                ? "Show less"
                                : "See all ›"}
                            </AppText>
                          </Pressable>
                        </View>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.breweryShelf}
                        >
                          {breweries
                            .filter(({ id }) => id !== null)
                            .slice(0, 3)
                            .map(({ id, name, beer_count }) =>
                              id === null ? null : (
                                <Pressable
                                  key={id}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Browse ${name}`}
                                  onPress={() => openBrewery(id)}
                                  style={({ pressed }) => [
                                    styles.breweryCard,
                                    {
                                      backgroundColor: theme.colors.surface,
                                      borderColor: theme.colors.borderMuted,
                                      opacity: pressed ? 0.75 : 1,
                                    },
                                  ]}
                                >
                                  <DiscoverArtwork name="brewery" size={72} />
                                  <AppText
                                    color="title"
                                    weight="semibold"
                                    numberOfLines={2}
                                  >
                                    {name}
                                  </AppText>
                                  <AppText
                                    variant="bodySmall"
                                    color="textSecondary"
                                  >
                                    {beer_count}{" "}
                                    {beer_count === 1 ? "beer" : "beers"}
                                  </AppText>
                                </Pressable>
                              ),
                            )}
                        </ScrollView>
                        {expandedBrowse === "breweries" && (
                          <BreweryList
                            breweries={breweries}
                            onBreweryPress={openBrewery}
                          />
                        )}
                      </View>
                    )}
                    <DiscoverCollections
                      openAll={() => navigation.navigate("AllCollections")}
                      openCollection={(id) =>
                        navigation.navigate("Collection", { collection_id: id })
                      }
                    />
                    {(categories.length > 0 || exploreStyles.length > 0) && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Browse styles and categories"
                        onPress={() => toggleBrowse("styles")}
                        style={styles.sectionAction}
                      >
                        <AppText color="accentEarnedLine" weight="semibold">
                          {expandedBrowse === "styles"
                            ? "Hide styles and categories"
                            : "Browse styles and categories ›"}
                        </AppText>
                      </Pressable>
                    )}
                  </>
                )}

              {expandedBrowse === "styles" && (
                <View style={styles.section}>
                  {exploreStyles.length > 0 && (
                    <>
                      <SectionHeading>All styles</SectionHeading>
                      <View style={styles.wrappingChips}>
                        {renderStyleChips(true)}
                      </View>
                    </>
                  )}
                  {categoryFilters(true)}
                </View>
              )}
              {newest.length > 0 && (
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
                        <AppText color="accentEarnedLine" weight="semibold">
                          {showAllNewest ? "Show less" : "See all ›"}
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
              )}
            </>
          ) : (
            <>
              {categoryFilters()}
              <View style={styles.resultsBlock}>
                {searchInput.trim() !== debouncedQuery ||
                (search.isPending && !search.isPaused) ? (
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
                ) : search.isError || (search.isPaused && !search.data) ? (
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
                      {search.isPaused
                        ? "Search is waiting for a connection"
                        : "Search is taking a break"}
                    </AppText>
                    <AppText
                      variant="body"
                      color="textSecondary"
                      style={styles.messageCopy}
                    >
                      {search.isPaused
                        ? "Reconnect, then try again."
                        : "Check your connection and try again."}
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
                    <View style={styles.sortControls}>
                      <AppText variant="bodySmall" color="textSecondary">
                        Sort loaded results
                      </AppText>
                      <FilterChip
                        label="Best match"
                        accessibilityLabel="Sort loaded search results by best match"
                        selected={!sortByName}
                        onPress={() => setSortByName(false)}
                      />
                      <FilterChip
                        label="Name A to Z"
                        accessibilityLabel="Sort loaded search results by name A to Z"
                        selected={sortByName}
                        onPress={() => setSortByName(true)}
                      />
                    </View>
                    {sortByName && search.hasNextPage && (
                      <AppText variant="bodySmall" color="textSecondary">
                        Only loaded results are sorted. Loading more can change
                        their order.
                      </AppText>
                    )}
                    {orderedResults.map((beer) => (
                      <BeerResultRow
                        key={beer.id}
                        beer={beer}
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
        </View>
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
      style={[
        styles.sectionTitle,
        { fontFamily: useTheme().fontFamilies.display, fontWeight: "normal" },
      ]}
    >
      {children}
    </AppText>
  );
}

function BreweryList({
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
      {breweries.map(({ id, name, beer_count }) =>
        id === null ? null : (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={"Browse " + name}
            accessibilityHint={
              beer_count + (beer_count === 1 ? " beer" : " beers")
            }
            onPress={() => onBreweryPress(id)}
            style={({ pressed }) => [
              styles.breweryRow,
              {
                borderBottomColor: colors.divider,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <View style={styles.beerCopy}>
              <AppText variant="body" color="title" weight="semibold">
                {name}
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                {beer_count} {beer_count === 1 ? "beer" : "beers"}
              </AppText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={17}
              color={colors.textSecondary}
            />
          </Pressable>
        ),
      )}
    </>
  );
}

function FilterChip({
  label,
  accessibilityLabel,
  selected,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected
            ? theme.mode === "dark"
              ? theme.colors.accentEarned
              : theme.colors.highlight
            : theme.colors.surface,
          borderColor: selected
            ? theme.colors.accentEarnedLine
            : theme.colors.borderMuted,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <AppText
        variant="bodySmall"
        color={
          selected
            ? theme.mode === "dark"
              ? "accentEarnedText"
              : "highlightText"
            : "title"
        }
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
}: {
  beer: BeverageSummary;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const secondary = beer.brewery?.name ?? beer.category?.name;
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
      <View style={[styles.beerTile, { backgroundColor: colors.surface }]}>
        <HomeArtwork name="tried" size={38} />
      </View>
      <View style={styles.beerCopy}>
        <AppText color="title" weight="semibold">
          {beer.name}
        </AppText>
        {secondary && (
          <AppText variant="bodySmall" color="textSecondary">
            {secondary}
          </AppText>
        )}
      </View>
      {beer.style && (
        <View
          style={[
            styles.styleTag,
            {
              borderColor: colors.borderMuted,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <AppText variant="bodySmall" color="title">
            {beer.style.name}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

export default SearchScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flexGrow: 1 },
  page: { width: "100%", maxWidth: 760, alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 18,
  },
  headerStack: { flexDirection: "column", alignItems: "flex-start" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  bell: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  filters: { marginTop: 8 },
  breweryShelf: { gap: 10, paddingVertical: 2 },
  breweryCard: {
    width: 140,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  beerTile: {
    width: 48,
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  styleTag: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: "35%",
  },
  searchBox: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 54,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    marginLeft: 10,
    minHeight: 50,
    paddingVertical: 9,
  },
  section: { marginTop: 18 },
  sectionTitle: { flexShrink: 1, fontSize: 22 },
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
  chipRow: { gap: 8, paddingVertical: 4 },
  wrappingChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingTop: 10,
  },
  chip: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: "center",
    minHeight: 48,
    maxWidth: "100%",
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
  sortControls: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  resultRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    minHeight: 66,
    paddingVertical: 8,
    paddingRight: 6,
  },
  beerCopy: { flex: 1, gap: 1 },
  beerArtwork: {
    alignItems: "center",
    justifyContent: "center",
    width: 50,
    height: 58,
  },
  beerImage: { height: "100%", width: "100%" },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  shortcut: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    flexBasis: 85,
    gap: 4,
    justifyContent: "center",
    minHeight: 102,
    paddingHorizontal: 5,
    paddingVertical: 10,
  },
  shortcutLabel: { width: "100%" },
  breweryRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    minHeight: 58,
    paddingVertical: 8,
  },
  status: { alignItems: "center", justifyContent: "center", minHeight: 120 },
  statusText: { marginTop: 12 },
  messageCard: { alignItems: "flex-start", marginTop: 12 },
  messageTitle: { marginTop: 10 },
  messageCopy: { marginTop: 6 },
  retryButton: { alignSelf: "flex-start", marginTop: 14 },
  loadMore: { marginTop: 8 },
});
