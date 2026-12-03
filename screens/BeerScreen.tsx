import React, { useEffect, useState } from "react";
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Share,
  // Image,
} from "react-native";
import { CollectionBeer } from "../Models/SQLData";
import { BeerProps } from "../props";
import {
  fetchCollection,
  fetchCollectionBeersByBeerId,
} from "../Models/Requests";
import {
  useBeer,
  useRemoveUserBeer,
  useSetUserBeer,
  useUserBeer,
} from "../features/beers/hooks";
import { BackgroundColor, TryLikeButtonColor } from "../Styles/colors";
import { Entypo, Ionicons } from "@expo/vector-icons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
// import * as Linking from "expo-linking";
// import { images } from "../Constants";

const BeerScreen = (props: BeerProps) => {
  const beerId = props.route.params.beer_id;
  // P0.3: beer data and the user's tried/liked state come from the typed
  // API client via TanStack Query domain hooks (features/beers/hooks.ts).
  // tried/liked are derived from the cached server row; the mutations
  // keep that cache current (optimistic only for the user's own row —
  // see features/beers/mutations.ts). Collection names below still use
  // the legacy Requests helpers; that migration is tracked in
  // docs/api-and-data.md.
  const { data: beer } = useBeer(beerId);
  const { data: userBeer } = useUserBeer(beerId);
  const setUserBeer = useSetUserBeer();
  const removeUserBeer = useRemoveUserBeer();
  const [collectionId, setCollectionId] = useState<number | undefined>(
    undefined,
  );
  const [collectionNames, setCollectionNames] = useState([] as string[]);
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
    // const beerImageUri = Image.resolveAssetSource(images.BeerIcon).uri;
    const shareOptions = {
      title: "Check out this beer on Beerpassport!",
      message: `I found this amazing beer on Beerpassport: ${beer?.name}. 🍻\n\nDiscover more about it here: ${universalBeerUrl}\n\nCheers!`,
    };
    try {
      await Share.share(shareOptions);
    } catch (err) {
      console.log("Error => ", err);
    }
  };

  const handleTriedPress = () => {
    setUserBeer.mutate({ beerId, liked: false, collectionId });
  };

  const handleLikedPress = () => {
    setUserBeer.mutate({ beerId, liked: true, collectionId });
  };

  const handleUnLikedPress = () => {
    setUserBeer.mutate({ beerId, liked: false, collectionId });
  };

  const handleUnTriedPress = () => {
    removeUserBeer.mutate(beerId);
  };

  const updateCollectionNamesAndIds = (collectionBeers: CollectionBeer[]) => {
    collectionBeers.forEach((collectionBeer: CollectionBeer) => {
      fetchCollection(collectionBeer.collection_id).then((collection) => {
        if (!collection) return;
        setCollectionId(collection.id);
        if (collectionNames.includes(collection.name)) return;
        setCollectionNames((prevCollectionNames) => [
          ...prevCollectionNames,
          collection.name,
        ]);
      });
    });
  };

  useEffect(() => {
    // Beer and userBeer now load through the hooks above; only the
    // collection names still load here (legacy helpers, see note above).
    const getCollectionNames = async () => {
      const collectionBeers = await fetchCollectionBeersByBeerId(beerId);
      updateCollectionNamesAndIds(collectionBeers);
    };

    getCollectionNames();
  }, [beerId]);

  return (
    <ScrollView style={styles.container}>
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
          <View style={styles.interactives}>
            {!tried && (
              <TouchableOpacity
                style={styles.button}
                onPress={handleTriedPress}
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
