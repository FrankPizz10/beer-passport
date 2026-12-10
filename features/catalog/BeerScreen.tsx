import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { analytics } from "../../analytics";
import {
  fetchCollection,
  fetchCollectionBeersByBeerId,
} from "../../api/legacyRequests";
import type { BeerProps } from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";
import type { CollectionBeer } from "../../types/models";
import {
  useBeer,
  useRemoveUserBeer,
  useSetUserBeer,
  useUserBeer,
} from "../beers/hooks";

const lighthouseCoast = require("../../assets/beer-detail/lighthouse-coast-day.png");
const standardPint = require("../../assets/beer-detail/standard-pint.png");

const BeerScreen = (props: BeerProps) => {
  const beerId = props.route.params.beer_id;
  const theme = useTheme();
  const beerQuery = useBeer(beerId);
  const userBeerQuery = useUserBeer(beerId);
  const beer = beerQuery.data;
  const userBeer = userBeerQuery.data;
  const setUserBeer = useSetUserBeer();
  const removeUserBeer = useRemoveUserBeer();
  const mutationPending = setUserBeer.isPending || removeUserBeer.isPending;
  const mutationError = setUserBeer.error ?? removeUserBeer.error;
  const mutationErrorMessage =
    mutationError instanceof Error ? mutationError.message : null;
  const [collectionId, setCollectionId] = useState<number | undefined>();
  const [collectionNames, setCollectionNames] = useState<string[]>([]);
  const [confirmedTriedBeerId, setConfirmedTriedBeerId] = useState<
    number | null
  >(null);
  const tried = !!userBeer;
  const liked = !!userBeer?.liked;

  const customShare = async () => {
    const universalBeerUrl = `https://web.beer-passport.com/beers?id=${beer?.id}`;
    try {
      await Share.share({
        title: "Check out this beer on Beerpassport!",
        message: `I found this amazing beer on Beerpassport: ${beer?.name}. 🍻\n\nDiscover more about it here: ${universalBeerUrl}\n\nCheers!`,
      });
      analytics.log("share_opened", { target: "beer" });
    } catch (err) {
      console.log("Error => ", err);
    }
  };

  const handleTriedPress = () => {
    if (mutationPending) return;
    setUserBeer.mutate(
      { beerId, liked: false, collectionId },
      { onSuccess: () => setConfirmedTriedBeerId(beerId) },
    );
  };
  const handleLikedPress = () => {
    if (!mutationPending)
      setUserBeer.mutate({ beerId, liked: true, collectionId });
  };
  const handleUnLikedPress = () => {
    if (!mutationPending)
      setUserBeer.mutate({ beerId, liked: false, collectionId });
  };
  const handleUnTriedPress = () => {
    if (mutationPending) return;
    setConfirmedTriedBeerId(null);
    removeUserBeer.mutate(beerId);
  };

  const updateCollectionNamesAndIds = useCallback(
    (collectionBeers: CollectionBeer[]) => {
      collectionBeers.forEach((collectionBeer) => {
        fetchCollection(collectionBeer.collection_id).then((collection) => {
          if (!collection) return;
          setCollectionId(collection.id);
          setCollectionNames((previous) =>
            previous.includes(collection.name)
              ? previous
              : [...previous, collection.name],
          );
        });
      });
    },
    [],
  );

  useEffect(() => {
    const loadCollections = async () => {
      const collectionBeers = await fetchCollectionBeersByBeerId(beerId);
      updateCollectionNamesAndIds(collectionBeers);
    };
    void loadCollections();
  }, [beerId, updateCollectionNamesAndIds]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
        contentContainerStyle={styles.content}
      >
        {beerQuery.isPending && (
          <View style={styles.statusContainer}>
            <ActivityIndicator size="large" color={theme.colors.title} />
            <AppText style={styles.statusText} align="center">
              Loading beer…
            </AppText>
          </View>
        )}
        {beerQuery.isError && (
          <View style={styles.statusContainer}>
            <AppText
              color="danger"
              weight="bold"
              align="center"
              style={styles.errorText}
            >
              This beer could not be loaded. Check your connection and try
              again.
            </AppText>
            <Button
              label="Retry"
              onPress={() => void beerQuery.refetch()}
              accessibilityLabel="Retry loading beer"
            />
          </View>
        )}
        {beer && (
          <View>
            <ImageBackground
              source={lighthouseCoast}
              resizeMode="contain"
              style={styles.hero}
              imageStyle={styles.heroImage}
            >
              <View style={styles.heroNav}>
                <TouchableOpacity
                  onPress={() => props.navigation.goBack()}
                  style={styles.iconButton}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                >
                  <Ionicons
                    name="arrow-back"
                    size={23}
                    color={theme.colors.title}
                  />
                  <AppText weight="semibold">Back</AppText>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={liked ? handleUnLikedPress : handleLikedPress}
                  style={styles.iconButton}
                  accessibilityRole="button"
                  accessibilityLabel={
                    liked ? "Unlike this beer" : "Like this beer"
                  }
                >
                  <Ionicons
                    name={liked ? "bookmark" : "bookmark-outline"}
                    size={23}
                    color={theme.colors.title}
                  />
                </TouchableOpacity>
              </View>
              <Image
                source={standardPint}
                resizeMode="contain"
                style={styles.pint}
                accessibilityLabel="Illustration of a pint of beer"
              />
            </ImageBackground>

            <View style={styles.details}>
              <AppText
                variant="display"
                color="title"
                style={styles.title}
                accessibilityRole="header"
              >
                {beer.name}
              </AppText>
              <View
                style={[styles.rule, { backgroundColor: theme.colors.divider }]}
              />
              {beer.brewery?.name ? (
                <DetailRow icon="business" label={beer.brewery.name} />
              ) : null}
              {beer.style?.style_name ? (
                <DetailRow icon="beer" label={beer.style.style_name} />
              ) : null}
              {beer.abv || beer.abv === 0 ? (
                <DetailRow icon="water" label={`${beer.abv}% ABV`} />
              ) : null}
              {!!beer.descript && (
                <AppText style={styles.description}>{beer.descript}</AppText>
              )}
              {collectionNames.length > 0 && (
                <AppText color="textSecondary" style={styles.collections}>
                  In {collectionNames.join(", ")}
                </AppText>
              )}
            </View>

            {userBeerQuery.isLoading && (
              <AppText style={styles.statusText} align="center">
                Loading your tried and liked status…
              </AppText>
            )}
            {userBeerQuery.isError && (
              <View style={styles.statusContainer}>
                <AppText
                  color="danger"
                  weight="bold"
                  align="center"
                  style={styles.errorText}
                >
                  Your tried and liked status could not be loaded.
                </AppText>
                <Button
                  label="Retry"
                  onPress={() => void userBeerQuery.refetch()}
                  accessibilityLabel="Retry loading tried and liked status"
                />
              </View>
            )}

            <View style={styles.actions}>
              <Button
                variant="highlight"
                label={tried ? "Tried" : "Mark tried"}
                onPress={tried ? handleUnTriedPress : handleTriedPress}
                disabled={mutationPending}
                loading={mutationPending}
                accessibilityLabel={
                  tried ? "Remove beer from tried list" : "Mark beer as tried"
                }
                style={styles.triedButton}
              />
              <TouchableOpacity
                style={[
                  styles.secondaryAction,
                  { borderColor: theme.colors.border },
                ]}
                onPress={liked ? handleUnLikedPress : handleLikedPress}
                disabled={mutationPending}
                accessibilityRole="button"
                accessibilityLabel={liked ? "Unlike beer" : "Like beer"}
              >
                <Ionicons
                  name={liked ? "heart" : "heart-outline"}
                  size={24}
                  color={theme.colors.title}
                />
                <AppText weight="semibold">Like</AppText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.shareAction,
                  { borderColor: theme.colors.border },
                ]}
                onPress={() => void customShare()}
                accessibilityRole="button"
                accessibilityLabel="Share beer"
              >
                <MaterialIcons
                  name="ios-share"
                  size={22}
                  color={theme.colors.title}
                />
              </TouchableOpacity>
            </View>

            {confirmedTriedBeerId === beerId && tried && (
              <View accessibilityRole="alert">
                <Card
                  color="surfaceMuted"
                  elevation="none"
                  radius="xl"
                  padding="xl"
                  style={styles.savedConfirmation}
                >
                  <View style={styles.savedHeading}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={theme.colors.accentEarned}
                    />
                    <AppText variant="title" color="title">
                      Saved to your Passport
                    </AppText>
                  </View>
                  <AppText variant="body" color="textSecondary">
                    {beer.name} is now in Tried.
                  </AppText>
                  <Button
                    label="View Passport"
                    accessibilityLabel="View your Passport"
                    variant="highlight"
                    onPress={() => props.navigation.navigate("YourBeers")}
                    style={styles.passportButton}
                  />
                  <Button
                    label="Continue discovering"
                    accessibilityLabel="Continue discovering beers"
                    variant="ghost"
                    onPress={() => props.navigation.goBack()}
                  />
                </Card>
              </View>
            )}

            {mutationErrorMessage && (
              <View style={styles.statusContainer}>
                <AppText
                  color="danger"
                  weight="bold"
                  align="center"
                  style={styles.errorText}
                >
                  {mutationErrorMessage}
                </AppText>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

function DetailRow({
  icon,
  label,
}: {
  icon: "business" | "beer" | "water";
  label: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={[styles.detailRow, { borderBottomColor: theme.colors.divider }]}
    >
      {icon === "beer" ? (
        <MaterialCommunityIcons
          name="beer-outline"
          size={23}
          color={theme.colors.title}
        />
      ) : (
        <Ionicons
          name={icon === "business" ? "business-outline" : "water-outline"}
          size={23}
          color={theme.colors.title}
        />
      )}
      <AppText weight="semibold" style={styles.detailText}>
        {label}
      </AppText>
    </View>
  );
}

export default BeerScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  content: { paddingBottom: 24 },
  hero: { height: 250, justifyContent: "space-between" },
  heroImage: { opacity: 0.95 },
  heroNav: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pint: { width: 148, height: 164, alignSelf: "center", marginBottom: -14 },
  details: { paddingHorizontal: 22, paddingTop: 26 },
  title: { fontFamily: "Georgia", marginBottom: 12 },
  rule: { height: 1, marginBottom: 1 },
  detailRow: {
    minHeight: 43,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  detailText: { flex: 1 },
  description: { marginTop: 16, marginBottom: 10 },
  collections: { marginTop: 6, marginBottom: 6 },
  statusContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
    paddingHorizontal: 20,
  },
  statusText: { marginTop: 10 },
  errorText: { marginBottom: 10 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 15,
  },
  triedButton: { flex: 1, minHeight: 56, borderRadius: 14 },
  secondaryAction: {
    minHeight: 56,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  shareAction: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  savedConfirmation: { marginHorizontal: 18, marginTop: 18, gap: 12 },
  savedHeading: { alignItems: "center", flexDirection: "row", gap: 10 },
  passportButton: { marginTop: 4 },
});
