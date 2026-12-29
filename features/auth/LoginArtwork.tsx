import React from "react";
import { Image, View } from "react-native";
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

export function PasswordVisibilityArtwork({ visible }: { visible: boolean }) {
  const theme = useTheme();
  return (
    <View
      testID={visible ? "password-visible-art" : "password-hidden-art"}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LoginArtwork name="eye" />
      {visible && (
        <View
          style={{
            position: "absolute",
            top: 15,
            left: 3,
            width: 26,
            height: 2,
            borderRadius: theme.radii.sm,
            backgroundColor: theme.colors.title,
            transform: [{ rotate: "-45deg" }],
          }}
        />
      )}
    </View>
  );
}
