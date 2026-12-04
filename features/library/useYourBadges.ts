import { useCallback, useState } from "react";
import { UserBadge } from "../../types/models";
import { config } from "../../Constants/env";
import { auth } from "../../auth/firebase";
import { useFocusEffect } from "@react-navigation/native";

export const useYourBadges = (userId?: number) => {
  const [badges, setBadges] = useState([] as UserBadge[]);
  const fetchBadges = useCallback(async () => {
    try {
      const badgesurl = userId
        ? `${config.apiUrl}/api/userbadges/${userId}`
        : `${config.apiUrl}/api/userbadges/`;
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch(badgesurl, {
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
      });
      const badges = await response.json();
      setBadges(badges);
    } catch (error) {
      console.log(error);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      fetchBadges();
    }, [fetchBadges]),
  );

  return badges;
};
