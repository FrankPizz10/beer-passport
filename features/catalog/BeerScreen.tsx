import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Share,
  // Image,
} from "react-native";
import { CollectionBeer } from "../../types/models";
import { BeerProps } from "../../app/navigationTypes";
import {
  fetchCollection,
  fetchCollectionBeersByBeerId,
} from "../../api/legacyRequests";
import {
  useBeer,
  useRemoveUserBeer,
  useSetUserBeer,
  useUserBeer,
} from "../beers/hooks";
import {
  BackgroundColor,
  ButtonColor,
  TitleColor,
  TryLikeButtonColor,
} from "../../theme/colors";
import { Entypo, Ionicons } from "@expo/vector-icons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { analytics } from "../../analytics";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useTheme } from "../../theme/ThemeProvider";

const BeerScreen = (props: BeerProps) => {
  const beerId = props.route.params.beer_id;
  const theme = useTheme();
  // P0.3: beer data and the user's tried/liked state come from the typed
  // API client via TanStack Query domain hooks (features/beers/hooks.ts).
  // tried/liked are derived from the cached server row; the mutations
  // keep that cache current (optimistic only for the user's own row —
  // see features/beers/mutations.ts). Collection names below still use
  // the legacy Requests helpers; that migration is tracked in
  // docs/api-and-data.md.
  // Query and mutation states are surfaced, never swallowed: both reads
  // render loading and recoverable error UI (with retry), and a failed
  // Try/Like/Unlike/Un-try renders its error below the buttons. A
  // userBeer 404 is NOT an error: the domain layer maps it to null
  // ("not tried yet"), which is the normal untried state.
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
  const [collectionId, setCollectionId] = useState<number | undefined>(
    undefined,
  );
  const [collectionNames, setCollectionNames] = useState([] as string[]);
  const [confirmedTriedBeerId, setConfirmedTriedBeerId] = useState<
    number | null
  >(null);
  const tried = !!userBeer;
  const liked = !!userBeer?.liked;

  const customShare = async () => {
    // const beerUrl = Linking.createURL("beer", {
    //   queryParams: {
    //     id: `${beer?.id}`,
    //   },
    //   isTripleSlashed: true,
    // });
    const universalBeerUrl = `https://web.beer-passport.com/beers?id=${beer?.id}`;
    const shareOptions = {
      title: "Check out this beer on Beerpassport!",
      message: `I found this amazing beer on Beerpassport: ${beer?.name}. 🍻\n\nDiscover more about it here: ${universalBeerUrl}\n\nCheers!`,
    };
    try {
      await Share.share(shareOptions);
      // P0.11: the share sheet opened (the user may then share or
      // dismiss it — either way the action was taken). The target
      // only; never the beer, its name, or the shared URL.
      analytics.log("share_opened", { target: "beer" });
    } catch (err) {
      console.log("Error => ", err);
    }
  };

  // While a mutation is in flight the buttons are disabled and the
  // handlers no-op, so a double tap cannot double-submit.
  const handleTriedPress = () => {
    if (mutationPending) return;
    setUserBeer.mutate(
      { beerId, liked: false, collectionId },
      { onSuccess: () => setConfirmedTriedBeerId(beerId) },
    );
  };

  const handleLikedPress = () => {
    if (mutationPending) return;
    setUserBeer.mutate({ beerId, liked: true, collectionId });
  };

  const handleUnLikedPress = () => {
    if (mutationPending) return;
    setUserBeer.mutate({ beerId, liked: false, collectionId });
  };

  const handleUnTriedPress = () => {
    if (mutationPending) return;
    setConfirmedTriedBeerId(null);
    removeUserBeer.mutate(beerId);
  };

  // The duplicate check runs inside the state updater so it reads
  // the latest names rather than the render-scope snapshot; the
  // visible result (each collection name listed once) is unchanged.
  const updateCollectionNamesAndIds = useCallback(
    (collectionBeers: CollectionBeer[]) => {
      collectionBeers.forEach((collectionBeer: CollectionBeer) => {
        fetchCollection(collectionBeer.collection_id).then((collection) => {
          if (!collection) return;
          setCollectionId(collection.id);
          setCollectionNames((prevCollectionNames) =>
            prevCollectionNames.includes(collection.name)
              ? prevCollectionNames
              : [...prevCollectionNames, collection.name],
          );
        });
      });
    },
    [],
  );

  useEffect(() => {
    // Beer and userBeer now load through the hooks above; only the
    // collection names still load here (legacy helpers, see note above).
    const getCollectionNames = async () => {
      const collectionBeers = await fetchCollectionBeersByBeerId(beerId);
      updateCollectionNamesAndIds(collectionBeers);
    };

    getCollectionNames();
  }, [beerId, updateCollectionNamesAndIds]);

  return (
    <ScrollView style={styles.container}>
      {beerQuery.isPending && (
        <View style={styles.statusContainer}>
          <ActivityIndicator size="large" color={TitleColor} />
          <Text style={styles.statusText} maxFontSizeMultiplier={1.2}>
            Loading beer…
          </Text>
        </View>
      )}
      {beerQuery.isError && (
        <View style={styles.statusContainer}>
          <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
            This beer could not be loaded. Check your connection and try again.
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={() => beerQuery.refetch()}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
              {" "}
              Retry{" "}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {beer && (
        <View>
          <View style={styles.titleContainer}>
            <Text style={styles.title} maxFontSizeMultiplier={1.2}>
              {beer.name}
            </Text>
            <Text style={styles.breweryTitle} maxFontSizeMultiplier={1.2}>
              {beer?.brewery?.name}
            </Text>
          </View>
          {userBeerQuery.isLoading && (
            <Text style={styles.statusText} maxFontSizeMultiplier={1.2}>
              Loading your tried and liked status…
            </Text>
          )}
          {userBeerQuery.isError && (
            <View style={styles.statusContainer}>
              <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
                Your tried and liked status could not be loaded.
              </Text>
              <TouchableOpacity
                style={styles.button}
                onPress={() => userBeerQuery.refetch()}
              >
                <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                  {" "}
                  Retry{" "}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={styles.interactives}>
            {!tried && (
              <TouchableOpacity
                style={styles.button}
                onPress={handleTriedPress}
                disabled={mutationPending}
              >
                <Ionicons name="checkbox-outline" size={24} color="#00FFFF" />
                <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                  {" "}
                  Try{" "}
                </Text>
              </TouchableOpacity>
            )}
            {tried && (
              <TouchableOpacity
                style={styles.button}
                onPress={handleUnTriedPress}
                disabled={mutationPending}
              >
                <Ionicons name="checkbox" size={24} color="#00FFFF" />
                <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                  {" "}
                  Try{" "}
                </Text>
              </TouchableOpacity>
            )}
            {!liked && (
              <TouchableOpacity
                style={styles.button}
                onPress={handleLikedPress}
                disabled={mutationPending}
              >
                <Entypo name="star-outlined" size={24} color="gold" />
                <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                  {" "}
                  Like{" "}
                </Text>
              </TouchableOpacity>
            )}
            {liked && (
              <TouchableOpacity
                style={styles.button}
                onPress={handleUnLikedPress}
                disabled={mutationPending}
              >
                <Entypo name="star" size={24} color="gold" />
                <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                  {" "}
                  Like{" "}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.button} onPress={customShare}>
              <MaterialIcons name="ios-share" size={24} color="black" />
              <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                {" "}
                Share{" "}
              </Text>
            </TouchableOpacity>
          </View>
          {mutationErrorMessage && (
            <View style={styles.statusContainer}>
              <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
                {mutationErrorMessage}
              </Text>
            </View>
          )}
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
          {beer.style && (
            <View style={styles.styleContainer}>
              <Text style={styles.style} maxFontSizeMultiplier={1.2}>
                {beer.style.style_name}
              </Text>
            </View>
          )}
          {(beer.abv || beer.abv === 0) && (
            <View style={styles.abvContainer}>
              <Text style={styles.abv} maxFontSizeMultiplier={1.2}>
                ABV: {beer.abv}
              </Text>
            </View>
          )}
          {!!beer.descript && (
            <View style={styles.descriptionContainer}>
              <Text style={styles.description} maxFontSizeMultiplier={1.2}>
                {beer.descript}
              </Text>
            </View>
          )}
          <View style={styles.breweryContainer}>
            {collectionNames.length > 0 && (
              <Text style={styles.brewery} maxFontSizeMultiplier={1.2}>
                Collections: {collectionNames.join(", ")}
              </Text>
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
};

export default BeerScreen;

const styles = StyleSheet.create({
  container: {
    backgroundColor: BackgroundColor,
  },
  titleContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    marginTop: 10,
  },
  statusContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    marginTop: 10,
    paddingHorizontal: 20,
  },
  statusText: {
    fontSize: Dimensions.get("window").width / 20,
    textAlign: "center",
    marginTop: 10,
  },
  errorText: {
    fontSize: Dimensions.get("window").width / 20,
    fontWeight: "bold",
    color: ButtonColor,
    textAlign: "center",
    marginBottom: 10,
  },
  title: {
    fontSize: Dimensions.get("window").width / 10,
    fontWeight: "bold",
    alignItems: "center",
    textAlign: "center",
  },
  interactives: {
    flexDirection: "row", // Align children in a row
    justifyContent: "center", // Center children horizontally
    alignItems: "center", // Center children vertically
    flexWrap: "wrap", // Allow wrapping if needed
    margin: 10, // Optional: Adjust margin as needed
  },
  breweryTitle: {
    fontSize: Dimensions.get("window").width / 15,
    alignItems: "center",
    textAlign: "center",
    marginTop: 10,
  },
  styleContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    marginTop: 10,
  },
  style: {
    fontSize: Dimensions.get("window").width / 18,
    fontWeight: "bold",
  },
  description: {
    fontSize: Dimensions.get("window").width / 20,
    width: Dimensions.get("window").width - 60,
  },
  descriptionContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  abv: {
    fontSize: Dimensions.get("window").width / 20,
    fontWeight: "bold",
  },
  abvContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  brewery: {
    fontSize: Dimensions.get("window").width / 20,
    fontWeight: "bold",
  },
  breweryContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  savedConfirmation: { marginHorizontal: 18, marginBottom: 20, gap: 12 },
  savedHeading: { alignItems: "center", flexDirection: "row", gap: 10 },
  passportButton: { marginTop: 4 },
  buttonContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  button: {
    backgroundColor: TryLikeButtonColor,
    shadowColor: "black",
    shadowOpacity: 0.5,
    shadowRadius: 5,
    shadowOffset: {
      width: 1,
      height: 1,
    },
    width: "32%",
    textAlign: "center",
    flexDirection: "row", // Align icon and text horizontally
    alignItems: "center", // Center icon and text vertically
    padding: 10,
    margin: 5, // Space between buttons
    borderRadius: 5,
  },
  buttonText: {
    fontSize: Dimensions.get("window").width / 18,
    fontWeight: "bold",
    textAlign: "center",
  },
});
