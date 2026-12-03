import { useCallback, useState } from "react";
import { UserBadge } from "../Models/SQLData";
import { config } from "../Constants/env";
import { auth } from "../Models/firebase";
import { useFocusEffect } from "@react-navigation/native";

export const useYourBadges = (userId?: number) => {
  const [badges, setBadges] = useState([] as UserBadge[]);
  const fetchBadges = async () => {
    try {
      const badgesurl = userId
        ? `${config.apiUrl}/api/userbadges/${userId}}`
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
  };

  useFocusEffect(
    useCallback(() => {
      fetchBadges();
    }, []),
  );

  return badges;
};
