import { useCallback, useState } from "react";
import { UserBadge } from "../../types/models";
import { config } from "../../Constants/env";
import { auth } from "../../auth/firebase";
import { useFocusEffect } from "@react-navigation/native";

const EMPTY_BADGES: UserBadge[] = [];

export const useYourBadges = (userId?: number) => {
  const [result, setResult] = useState<{
    userId?: number;
    badges: UserBadge[];
  }>();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const fetchBadges = async () => {
        try {
          const url = `${config.apiUrl}/api/userbadges/${userId || ""}`;
          const token = await auth.currentUser?.getIdToken();
          const response = await fetch(url, {
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              Authorization: "Bearer " + token,
            },
          });
          const badges: UserBadge[] = await response.json();
          if (active) setResult({ userId, badges });
        } catch (error) {
          if (active) console.log(error);
        }
      };
      void fetchBadges();
      return () => {
        active = false;
      };
    }, [userId]),
  );

  return result?.userId === userId
    ? (result?.badges ?? EMPTY_BADGES)
    : EMPTY_BADGES;
};
