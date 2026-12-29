import React from "react";
import { Image, type ImageSourcePropType } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

const artwork = {
  back: {
    light: require("../../assets/heritage/beer-detail/bd01-day.png"),
    dark: require("../../assets/heritage/beer-detail/bd01-night.png"),
  },
  share: {
    light: require("../../assets/heritage/beer-detail/bd02-day.png"),
    dark: require("../../assets/heritage/beer-detail/bd02-night.png"),
  },
  style: {
    light: require("../../assets/heritage/beer-detail/bd03-day.png"),
    dark: require("../../assets/heritage/beer-detail/bd03-night.png"),
  },
  category: {
    light: require("../../assets/heritage/beer-detail/bd04-day.png"),
    dark: require("../../assets/heritage/beer-detail/bd04-night.png"),
  },
  tried: {
    light: require("../../assets/heritage/beer-detail/bd05-day.png"),
    dark: require("../../assets/heritage/beer-detail/bd05-night.png"),
  },
} satisfies Record<string, Record<"light" | "dark", ImageSourcePropType>>;

export function BeerDetailArtwork({
  name,
  size = 32,
}: {
  name: keyof typeof artwork;
  size?: number;
}) {
  const { mode } = useTheme();
  return (
    <Image
      testID={`beer-detail-artwork-${name}`}
      source={artwork[name][mode]}
      resizeMode="contain"
      accessible={false}
      importantForAccessibility="no"
      style={{ width: size, height: size }}
    />
  );
}
