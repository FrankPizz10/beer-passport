import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { isApiErrorKind } from "../../api/errors";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { useTheme } from "../../theme/ThemeProvider";
import { useCatalog } from "./hooks";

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
  const { detail, beers } = useCatalog(kind, id);
  const label = kind === "breweries" ? "Brewery" : "Category";
  const data = detail.data;
  const title = data?.title;
  const location = data?.location;
  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      edges={["top", "bottom"]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <ContextualBackButton label={backLabel} onPress={onBack} />
        {detail.isPending && !detail.isPaused ? (
          <ActivityIndicator
            accessibilityLabel={`Loading ${label}`}
            color={theme.colors.textPrimary}
          />
        ) : detail.isError || (detail.isPaused && !detail.data) ? (
          <View style={styles.state}>
            <AppText variant="title">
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
                onPress={() => {
                  void detail.refetch();
                }}
              />
            )}
          </View>
        ) : (
          <>
            <AppText variant="bodySmall" color="textSecondary">
              {label.toUpperCase()}
            </AppText>
            <AppText
              testID={`catalog.${kind === "breweries" ? "brewery" : "category"}.title`}
              variant="display"
              color="title"
              style={{ fontFamily: theme.fontFamilies.display }}
              accessibilityRole="header"
            >
              {typeof title === "string" ? title : ""}
            </AppText>
            {!!location && <AppText color="textSecondary">{location}</AppText>}
            <View style={styles.section}>
              <AppText variant="title" accessibilityRole="header">
                {kind === "categories" ? "Trending beers" : "Beers"}
              </AppText>
            </View>
            {beers.isPending && !beers.isPaused ? (
              <ActivityIndicator
                accessibilityLabel="Loading beers"
                color={theme.colors.textPrimary}
              />
            ) : beers.isError || (beers.isPaused && !beers.data) ? (
              <View style={styles.state}>
                <AppText>
                  {beers.isPaused
                    ? "Waiting for a connection to load beers."
                    : "Couldn’t load beers."}
                </AppText>
                <Button
                  label="Try again"
                  accessibilityLabel="Retry beers"
                  onPress={() => {
                    void beers.refetch();
                  }}
                />
              </View>
            ) : beers.data?.length === 0 ? (
              <AppText color="textSecondary">No beers to show yet.</AppText>
            ) : (
              beers.data?.map((beer) => (
                <Pressable
                  key={beer.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${beer.name}`}
                  onPress={() => onBeer(beer.id)}
                  style={[
                    styles.row,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <AppText variant="title" style={styles.rowTitle}>
                    {beer.name}
                  </AppText>
                  <AppText color="textSecondary">›</AppText>
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  section: { marginTop: 24 },
  state: { gap: 16, marginVertical: 24 },
  row: {
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  rowTitle: { flex: 1 },
});
