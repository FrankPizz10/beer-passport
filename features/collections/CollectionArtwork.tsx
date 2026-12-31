import React from "react";
import { Image, type ImageSourcePropType } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../theme/ThemeProvider";

const artwork = {
  plane: {
    light: require("../../assets/heritage/passport/plane-day.png"),
    dark: require("../../assets/heritage/passport/plane-night.png"),
  },
  stamp: {
    light: require("../../assets/heritage/passport/stamp-day.png"),
    dark: require("../../assets/heritage/passport/stamp-night.png"),
  },
} satisfies Record<string, Record<"light" | "dark", ImageSourcePropType>>;

export function CollectionArtwork({
  name,
  size,
}: {
  name: keyof typeof artwork;
  size: number;
}) {
  const { mode } = useTheme();
  return (
    <Image
      testID={`collection-artwork-${name}`}
      source={artwork[name][mode]}
      resizeMode="contain"
      accessible={false}
      importantForAccessibility="no"
      style={{ width: size, height: name === "stamp" ? size * 1.25 : size }}
    />
  );
}

/** Filled visa artwork is reserved for server-confirmed completed collections. */
export function CollectionLeadingIcon({
  completed,
  size,
}: {
  completed: boolean;
  size: number;
}) {
  const { colors } = useTheme();
  return completed ? (
    <CollectionArtwork name="stamp" size={size} />
  ) : (
    <Ionicons
      name="ticket-outline"
      color={colors.accentEarnedLine}
      size={size}
      accessible={false}
    />
  );
}
