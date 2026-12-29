import React from "react";
import { Image, View, type ImageSourcePropType } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

const artwork = {
  compass: {
    light: require("../../assets/heritage/home/ui01-day.png"),
    dark: require("../../assets/heritage/home/ui01-night.png"),
  },
  ship: {
    light: require("../../assets/heritage/home/hero-day.png"),
    dark: require("../../assets/heritage/home/hero-night.png"),
  },
  tried: {
    light: require("../../assets/heritage/home/av10-day.png"),
    dark: require("../../assets/heritage/home/av10-night.png"),
  },
  likes: {
    light: require("../../assets/heritage/home/ui03-day.png"),
    dark: require("../../assets/heritage/home/ui03-night.png"),
  },
  badges: {
    light: require("../../assets/heritage/home/ui04-day.png"),
    dark: require("../../assets/heritage/home/ui04-night.png"),
  },
} satisfies Record<string, Record<"light" | "dark", ImageSourcePropType>>;

/** Decorative artwork. Its surrounding text and controls carry the meaning. */
export function HomeArtwork({
  name,
  size,
}: {
  name: keyof typeof artwork;
  size: number;
}) {
  const { mode } = useTheme();
  if (name === "ship") {
    // HERO-01 has a clear left half. Display its right half at its native ratio.
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: size,
          height: size,
          overflow: "hidden",
          alignSelf: "flex-end",
        }}
      >
        <Image
          testID="home-artwork-ship"
          source={artwork.ship[mode]}
          accessible={false}
          resizeMode="contain"
          style={{
            position: "absolute",
            right: 0,
            width: size * 2,
            height: size,
          }}
        />
      </View>
    );
  }
  return (
    <Image
      testID={`home-artwork-${name}`}
      source={artwork[name][mode]}
      accessible={false}
      resizeMode="contain"
      style={styles.iconWithSize(size)}
    />
  );
}

const styles = {
  iconWithSize: (size: number) => ({ width: size, height: size }),
};
