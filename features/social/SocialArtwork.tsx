import React from "react";
import { Image, type ImageSourcePropType } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

const artwork = {
  friends: {
    light: require("../../assets/heritage/updates/up01-day.png"),
    dark: require("../../assets/heritage/updates/up01-night.png"),
  },
  search: {
    light: require("../../assets/heritage/discover/dc03-day.png"),
    dark: require("../../assets/heritage/discover/dc03-night.png"),
  },
  back: {
    light: require("../../assets/heritage/beer-detail/bd01-day.png"),
    dark: require("../../assets/heritage/beer-detail/bd01-night.png"),
  },
  settings: {
    light: require("../../assets/heritage/social/settings-light.png"),
    dark: require("../../assets/heritage/social/settings-dark.png"),
  },
  lock: {
    light: require("../../assets/heritage/login/lg-02-lock.png"),
    dark: require("../../assets/heritage/login/lg-02-lock-night.png"),
  },
} satisfies Record<string, Record<"light" | "dark", ImageSourcePropType>>;

export function SocialArtwork({
  name,
  size = 32,
}: {
  name: keyof typeof artwork;
  size?: number;
}) {
  const { mode } = useTheme();
  return (
    <Image
      testID={`social-artwork-${name}`}
      source={artwork[name][mode]}
      accessible={false}
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}
