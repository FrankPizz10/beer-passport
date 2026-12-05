/**
 * Shared style objects (moved from Styles/styles.ts in P0.8).
 *
 * LEGACY surface (P0.10): these static objects are bound to the
 * light appearance by construction and are kept only for the
 * unmigrated screens that already consume them. The token-driven
 * successor is the shared primitives in components/ (Card, Button,
 * AppText), which resolve the active theme at render time. New
 * code must not import these styles; values are unchanged from the
 * V1 definitions so unmigrated screens render exactly as before.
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
