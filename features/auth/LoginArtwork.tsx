import React from "react";
import { Image } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

const art = {
  mail: {
    light: require("../../assets/heritage/login/lg-01-mail.png"),
    dark: require("../../assets/heritage/login/lg-01-mail-night.png"),
  },
  lock: {
    light: require("../../assets/heritage/login/lg-02-lock.png"),
    dark: require("../../assets/heritage/login/lg-02-lock-night.png"),
  },
  eye: {
    light: require("../../assets/heritage/login/lg-03-eye.png"),
    dark: require("../../assets/heritage/login/lg-03-eye-night.png"),
  },
};

export function LoginArtwork({ name }: { name: keyof typeof art }) {
  const { mode } = useTheme();
  return (
    <Image
      source={art[name][mode]}
      accessible={false}
      resizeMode="contain"
      style={{ width: 32, height: 32 }}
    />
  );
}
