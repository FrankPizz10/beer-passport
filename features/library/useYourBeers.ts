import { useCallback, useState } from "react";
import { Beer, UserBeer } from "../../types/models";
import { config } from "../../Constants/env";
import { auth } from "../../auth/firebase";
import { useFocusEffect } from "@react-navigation/native";

export const useYourBeers = (userId: number | undefined) => {
  const [triedBeers, setTriedBeers] = useState<Beer[]>();
  const [likedBeers, setLikedBeers] = useState<Beer[]>();

  const fetchBeersHelper = async (url: string, tried: boolean) => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
      });
      const responseData: UserBeer[] = await response.json();
      const filteredBeers: Beer[] = responseData.flatMap(({ beers }) => {
        // Use a conditional check to handle cases where beers is undefined
        return beers ? beers : [];
      });
      if (tried) {
        setTriedBeers(filteredBeers);
      } else {
        setLikedBeers(filteredBeers);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const triedUrl = `${config.apiUrl}/api/triedbeers/${userId}`;
      const likedUrl = `${config.apiUrl}/api/likedbeers/${userId}`;
      fetchBeersHelper(triedUrl, true);
      fetchBeersHelper(likedUrl, false);
      // fetchBeersHelper is redefined every render and only reads
      // module-level imports and the state setters, so userId is the
      // only reactive value this callback closes over.
    }, [userId]),
  );

  return { triedBeers, likedBeers };
};
