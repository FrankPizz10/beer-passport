import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { isApiErrorKind } from "../../api/errors";
import { AppText } from "../../components/AppText";
import { BeerArtwork } from "../../components/BeerArtwork";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { canonicalUrlFor } from "../../deepLinks/routes";
import { useTheme, useAppearanceMode } from "../../theme/ThemeProvider";
import { DiscoverArtwork } from "../search/DiscoverArtwork";
import { useCollectionTried } from "../collections/useCollectionTried";
import { BeerDetailArtwork } from "./BeerDetailArtwork";
import { useCatalog } from "./hooks";
import { useCatalogRows } from "./useCatalogRows";

type Props = {
  kind: "breweries" | "categories";
  id: number;
  backLabel?: string;
  onBack: () => void;
  onBeer: (id: number) => void;
};

export function catalogReturnLabel(previousRoute?: string) {
  switch (previousRoute) {
    case "SearchBeers":
      return "Back to Discover";
    case "Beer":
      return "Back to beer";
    case "Brewery":
      return "Back to brewery";
    case "Category":
      return "Back to category";
    case "Collection":
      return "Back to collection";
    case "AllCollections":
      return "Back to collections";
    case "YourBeers":
      return "Back to Passport";
    case "FriendProfile":
      return "Back to profile";
    default:
      return "Back to Home";
  }
}

export function CatalogScreen({
  kind,
  id,
  backLabel = "Go back",
  onBack,
  onBeer,
}: Props) {
  const theme = useTheme();
  const mode = useAppearanceMode();
  const { detail, beers } = useCatalog(kind, id);
  const tried = useCollectionTried();
  const enrichment = useCatalogRows(beers.data ?? []);
  const { rows } = enrichment;
  const [styleFilter, setStyleFilter] = useState<number>();
  const label = kind === "breweries" ? "Brewery" : "Category";
  const data = detail.data;
  const stylesAvailable = [
    ...new Map(
      rows.flatMap((row) =>
        row.styleId !== null && row.style
          ? [[row.styleId, row.style] as const]
          : [],
      ),
    ).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  const selectedStyleAvailable =
    styleFilter === undefined ||
    stylesAvailable.some(([styleId]) => styleId === styleFilter);
  useEffect(() => {
    if (enrichment.stylesComplete && !selectedStyleAvailable) {
      setStyleFilter(undefined);
    }
  }, [enrichment.stylesComplete, selectedStyleAvailable]);
  const visible =
    styleFilter === undefined ||
    !enrichment.stylesComplete ||
    !selectedStyleAvailable
      ? rows
      : rows.filter((row) => row.styleId === styleFilter);
  const share = async () => {
    if (!data) return;
    const destination =
      kind === "breweries"
        ? {
            screen: "Brewery" as const,
            params: { brewery_id: id },
            key: String(id),
          }
        : {
            screen: "Category" as const,
            params: { cat_id: id },
            key: String(id),
          };
    try {
      await Share.share({
        title: `Share ${label.toLowerCase()}`,
        message: `${data.title}\n${canonicalUrlFor(destination)}`,
      });
    } catch {
      // The native share sheet may be unavailable.
    }
  };
  return (
    <SafeAreaView
      style={[layout.root, { backgroundColor: theme.colors.background }]}
      edges={["top", "bottom"]}
    >
      <View
        style={[layout.header, { borderBottomColor: theme.colors.divider }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          onPress={onBack}
          style={layout.iconButton}
        >
          <BeerDetailArtwork name="back" size={30} />
        </Pressable>
        {data && kind === "breweries" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share brewery"
            onPress={() => void share()}
            style={layout.iconButton}
          >
            <BeerDetailArtwork name="share" size={30} />
          </Pressable>
        ) : (
          <View style={layout.iconButton} />
        )}
      </View>
      <ScrollView
        contentContainerStyle={layout.content}
        showsVerticalScrollIndicator={false}
      >
        {detail.isPending && !detail.isPaused && !data ? (
          <ActivityIndicator
            accessibilityLabel={`Loading ${label}`}
            color={theme.colors.title}
          />
        ) : !data ? (
          <Card color="surface" elevation="none" style={layout.state}>
            <AppText variant="title" color="title">
              {detail.isError && isApiErrorKind(detail.error, "notFound")
                ? `${label} not found`
                : detail.isPaused
                  ? `Waiting for a connection to load this ${label.toLowerCase()}.`
                  : `Couldn’t load ${label.toLowerCase()}`}
            </AppText>
            {!(detail.isError && isApiErrorKind(detail.error, "notFound")) && (
              <Button
                label="Try again"
                accessibilityLabel={`Retry ${label}`}
                onPress={() => void detail.refetch()}
              />
            )}
          </Card>
        ) : (
          <>
            {(detail.isError || detail.isPaused) && (
              <View style={layout.state} accessibilityLiveRegion="polite">
                <AppText color="textSecondary">
                  {detail.isPaused
                    ? "Showing previously loaded details while offline."
                    : "Couldn’t refresh these details."}
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel={`Retry ${label}`}
                  onPress={() => void detail.refetch()}
                />
              </View>
            )}
            {kind === "breweries" ? (
              <Card
                color="surface"
                elevation="none"
                radius="xxl"
                padding="xxl"
                style={[
                  layout.breweryHero,
                  { borderColor: theme.colors.borderMuted },
                ]}
              >
                <DiscoverArtwork name="brewery" size={140} />
                <AppText
                  testID="catalog.brewery.title"
                  variant="display"
                  color="title"
                  accessibilityRole="header"
                  align="center"
                  style={{
                    fontFamily: theme.fontFamilies.display,
                    fontWeight: "normal",
                  }}
                >
                  {data.title}
                </AppText>
                {!!data.location && (
                  <AppText color="textSecondary" align="center">
                    {data.location}
                  </AppText>
                )}
                {beers.data && (
                  <View
                    style={[
                      layout.tag,
                      {
                        borderColor: theme.colors.accentEarnedLine,
                        alignSelf: "center",
                      },
                    ]}
                  >
                    <AppText
                      variant="bodySmall"
                      color="title"
                      weight="semibold"
                    >
                      {beers.data.length} beers
                    </AppText>
                  </View>
                )}
              </Card>
            ) : (
              <View style={layout.categoryHero}>
                <View style={layout.copy}>
                  <AppText
                    testID="catalog.category.title"
                    variant="display"
                    color="title"
                    accessibilityRole="header"
                    style={{
                      fontFamily: theme.fontFamilies.display,
                      fontWeight: "normal",
                      fontSize: 40,
                    }}
                  >
                    {data.title}
                  </AppText>
                  {beers.data && (
                    <AppText color="textSecondary">
                      {beers.data.length} beers shown
                    </AppText>
                  )}
                </View>
                <BeerDetailArtwork name="category" size={88} />
              </View>
            )}
            <AppText
              variant="title"
              color="title"
              accessibilityRole="header"
              style={{
                fontFamily: theme.fontFamilies.display,
                fontWeight: "normal",
              }}
            >
              {kind === "categories" ? "Trending beers" : "Beers"}
            </AppText>
            {(enrichment.loading ||
              enrichment.failed ||
              !enrichment.stylesComplete) && (
              <View style={layout.state} accessibilityLiveRegion="polite">
                <AppText color="textSecondary">
                  {enrichment.loading
                    ? "Loading beer details…"
                    : enrichment.failed
                      ? "Some beer details couldn’t load."
                      : "Style filters are unavailable until all styles are known."}
                </AppText>
                {enrichment.canRetry && (
                  <Button
                    label="Retry beer details"
                    accessibilityLabel="Retry beer details"
                    variant="ghost"
                    onPress={() => void enrichment.retry()}
                  />
                )}
              </View>
            )}
            {enrichment.stylesComplete && !!stylesAvailable.length && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={layout.chips}
              >
                {[[undefined, "All styles"] as const, ...stylesAvailable].map(
                  ([styleId, name]) => {
                    const selected = styleFilter === styleId;
                    return (
                      <Pressable
                        key={styleId ?? "all"}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setStyleFilter(styleId)}
                        style={[
                          layout.chip,
                          {
                            backgroundColor: selected
                              ? mode === "dark"
                                ? theme.colors.accentEarned
                                : theme.colors.highlight
                              : theme.colors.surface,
                            borderColor: selected
                              ? theme.colors.accentEarnedLine
                              : theme.colors.borderMuted,
                          },
                        ]}
                      >
                        <AppText
                          variant="bodySmall"
                          weight="semibold"
                          color={
                            selected
                              ? mode === "dark"
                                ? "accentEarnedText"
                                : "highlightText"
                              : "title"
                          }
                        >
                          {name}
                        </AppText>
                      </Pressable>
                    );
                  },
                )}
              </ScrollView>
            )}
            {beers.data && (beers.isError || beers.isPaused) && (
              <View style={layout.state}>
                <AppText color="textSecondary">
                  {beers.isPaused
                    ? "Showing previously loaded results while offline."
                    : "Couldn’t refresh beers."}
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry beers"
                  onPress={() => void beers.refetch()}
                />
              </View>
            )}
            {beers.isPending && !beers.isPaused && !beers.data ? (
              <ActivityIndicator
                accessibilityLabel="Loading beers"
                color={theme.colors.title}
              />
            ) : !beers.data ? (
              <Card color="surface" elevation="none" style={layout.state}>
                <AppText color="textSecondary">
                  {beers.isPaused
                    ? "Waiting for a connection to load beers."
                    : "Couldn’t load beers."}
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry beers"
                  onPress={() => void beers.refetch()}
                />
              </Card>
            ) : !visible.length ? (
              <Card color="surface" elevation="none">
                <AppText color="textSecondary">
                  {styleFilter === undefined
                    ? "No beers to show yet."
                    : "No beers match this style."}
                </AppText>
              </Card>
            ) : (
              visible.map((beer) => {
                const status = tried.ids ? tried.ids.has(beer.id) : undefined;
                return (
                  <Pressable
                    key={beer.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${beer.name}${status ? ", tried" : ""}`}
                    onPress={() => onBeer(beer.id)}
                    style={({ pressed }) => [
                      layout.row,
                      {
                        borderBottomColor: theme.colors.divider,
                        opacity: pressed ? 0.76 : 1,
                      },
                    ]}
                  >
                    <BeerArtwork size={56} />
                    <View style={layout.copy}>
                      <AppText
                        variant="title"
                        color="title"
                        style={{
                          fontFamily: theme.fontFamilies.display,
                          fontWeight: "normal",
                        }}
                      >
                        {beer.name}
                      </AppText>
                      {kind === "categories" && beer.brewery && (
                        <AppText variant="bodySmall" color="textSecondary">
                          {beer.brewery}
                        </AppText>
                      )}
                      {beer.abv !== undefined && (
                        <AppText variant="bodySmall" color="textSecondary">
                          {beer.abv}% ABV
                        </AppText>
                      )}
                      {beer.style && (
                        <View
                          style={[
                            layout.tag,
                            {
                              borderColor: theme.colors.borderMuted,
                              backgroundColor: theme.colors.surface,
                            },
                          ]}
                        >
                          <AppText variant="bodySmall" color="title">
                            {beer.style}
                          </AppText>
                        </View>
                      )}
                    </View>
                    {status === true ? (
                      <BeerDetailArtwork name="tried" size={28} />
                    ) : status === false ? (
                      <Ionicons
                        name="ellipse-outline"
                        size={25}
                        color={theme.colors.textSecondary}
                        accessible={false}
                      />
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const layout = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 32,
    gap: 16,
  },
  breweryHero: {
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  categoryHero: { flexDirection: "row", alignItems: "center", gap: 12 },
  copy: { flex: 1, gap: 4 },
  state: { gap: 12 },
  chips: { gap: 8 },
  chip: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tag: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
});
