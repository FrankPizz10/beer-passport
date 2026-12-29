import React from "react";
import { Image } from "react-native";
import { useAppearanceMode } from "../../theme/ThemeProvider";

const friends = {
  light: require("../../assets/heritage/updates/up01-day.png"),
  dark: require("../../assets/heritage/updates/up01-night.png"),
};

export function UpdatesArtwork({
  name,
  size,
}: {
  name: "plane" | "friends";
  size: number;
}) {
  const mode = useAppearanceMode();
  const plane =
    mode === "light"
      ? require("../../assets/heritage/passport/plane-day.png")
      : require("../../assets/heritage/passport/plane-night.png");
  return (
    <Image
      testID={`updates-artwork-${name}`}
      source={name === "friends" ? friends[mode] : plane}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}
