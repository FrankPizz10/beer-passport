/**
 * Shared style objects (moved from Styles/styles.ts in P0.8). Part of
 * the theme/ boundary; P0.10 will grow this into token-driven shared
 * primitives. Values are unchanged from the V1 definitions.
 */
import { Dimensions, StyleSheet } from "react-native";
import { MainButtonColor } from "./colors";

export const standardStyles = StyleSheet.create({
  basicCard: {
    backgroundColor: MainButtonColor,
    padding: 10,
    margin: 10,
    minHeight: Dimensions.get("window").height / 15,
    borderRadius: 5,
    alignContent: "center",
    justifyContent: "center",
    shadowColor: "black",
    shadowOpacity: 0.5,
    shadowRadius: 5,
    shadowOffset: {
      width: 1,
      height: 1,
    },
  },
  basicCardText: {
    fontSize: Dimensions.get("window").width * 0.05,
    fontWeight: "bold",
  },
});
