import { useCallback, useState } from "react";
import { Beer, UserBeer } from "../../types/models";
import { config } from "../../Constants/env";
import { auth } from "../../auth/firebase";
import { useFocusEffect } from "@react-navigation/native";

type BeerResult = { userId: number | undefined; beers: Beer[] };

export const useYourBeers = (userId: number | undefined) => {
  const [tried, setTried] = useState<BeerResult>();
  const [liked, setLiked] = useState<BeerResult>();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (userId === undefined) {
        return () => {
          active = false;
        };
      }
      const fetchBeers = async (kind: "tried" | "liked") => {
        try {
          const token = await auth.currentUser?.getIdToken();
          const response = await fetch(
            `${config.apiUrl}/api/${kind}beers/${userId}`,
            {
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                Authorization: "Bearer " + token,
              },
            },
          );
          const rows: UserBeer[] = await response.json();
          if (!active) return;
          const result = {
            userId,
            beers: rows.flatMap(({ beers }) => beers ?? []),
          };
          if (kind === "tried") setTried(result);
          else setLiked(result);
        } catch (error) {
          if (active) console.log(error);
        }
      };
      void fetchBeers("tried");
      void fetchBeers("liked");
      return () => {
        active = false;
      };
    }, [userId]),
  );

  return {
    triedBeers: tried?.userId === userId ? tried?.beers : undefined,
    likedBeers: liked?.userId === userId ? liked?.beers : undefined,
  };
};
