import React from "react";
import {
  Image,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from "react-native";
import { useTheme } from "../theme/ThemeProvider";

type AppearanceArtwork = Record<"light" | "dark", ImageSourcePropType>;

const glass: AppearanceArtwork = {
  light: require("../assets/heritage/home/av10-day.png"),
  dark: require("../assets/heritage/home/av10-night.png"),
};

/** Only pass artwork whose association has been verified by the caller. */
export function resolveBeerArtwork(
  mode: "light" | "dark",
  approved?: {
    product?: AppearanceArtwork;
    categoryOrStyle?: AppearanceArtwork;
  },
): ImageSourcePropType {
  return (approved?.product ?? approved?.categoryOrStyle ?? glass)[mode];
}

export function BeerArtwork({
  approved,
  size = 104,
}: {
  approved?: {
    product?: AppearanceArtwork;
    categoryOrStyle?: AppearanceArtwork;
  };
  size?: number;
}) {
  const { mode, colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.slot,
        { width: size, height: size, backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Image
        testID="beer-artwork"
        source={resolveBeerArtwork(mode, approved)}
        resizeMode="contain"
        accessible={false}
        style={styles.image}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { borderRadius: 12, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
});
