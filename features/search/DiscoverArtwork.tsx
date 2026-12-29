import React from "react";
import { Image, type ImageSourcePropType } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

const artwork = {
  brewery: {
    light: require("../../assets/heritage/discover/dc01-day.png"),
    dark: require("../../assets/heritage/discover/dc01-night.png"),
  },
  globe: {
    light: require("../../assets/heritage/discover/dc02-day.png"),
    dark: require("../../assets/heritage/discover/dc02-night.png"),
  },
  search: {
    light: require("../../assets/heritage/discover/dc03-day.png"),
    dark: require("../../assets/heritage/discover/dc03-night.png"),
  },
  bell: {
    light: require("../../assets/heritage/discover/dc04-day.png"),
    dark: require("../../assets/heritage/discover/dc04-night.png"),
  },
} satisfies Record<string, Record<"light" | "dark", ImageSourcePropType>>;

export function DiscoverArtwork({
  name,
  size,
  inverse = false,
}: {
  name: keyof typeof artwork;
  size: number;
  inverse?: boolean;
}) {
  const { mode } = useTheme();
  return (
    <Image
      testID={`discover-artwork-${name}`}
      source={artwork[name][inverse ? "dark" : mode]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}
