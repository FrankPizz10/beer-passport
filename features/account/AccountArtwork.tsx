import React from "react";
import { Image } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

const artwork = {
  edit: [
    require("../../assets/heritage/account/AC-01-pencil-day.png"),
    require("../../assets/heritage/account/AC-01-pencil-night.png"),
  ],
  appearance: [
    require("../../assets/heritage/account/AC-02-sun-moon-day.png"),
    require("../../assets/heritage/account/AC-02-sun-moon-night.png"),
  ],
  help: [
    require("../../assets/heritage/account/AC-03-help-day.png"),
    require("../../assets/heritage/account/AC-03-help-night.png"),
  ],
  logout: [
    require("../../assets/heritage/account/AC-04-logout-day.png"),
    require("../../assets/heritage/account/AC-04-logout-night.png"),
  ],
  delete: [
    require("../../assets/heritage/account/AC-05-trash-day.png"),
    require("../../assets/heritage/account/AC-05-trash-night.png"),
  ],
} as const;

export function AccountArtwork({
  name,
  size = 40,
}: {
  name: keyof typeof artwork;
  size?: number;
}) {
  const { mode } = useTheme();
  return (
    <Image
      testID={`account-artwork-${name}`}
      source={artwork[name][mode === "light" ? 0 : 1]}
      accessible={false}
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}
