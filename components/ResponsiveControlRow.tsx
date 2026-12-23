import React, { type ReactNode } from "react";
import {
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";

export function ResponsiveControlRow({
  children,
  testID,
}: {
  children: ReactNode;
  testID?: string;
}) {
  const { fontScale } = useWindowDimensions();

  return (
    <View testID={testID} style={responsiveControlRowStyle(fontScale)}>
      {children}
    </View>
  );
}

export function responsiveControlRowStyle(
  fontScale: number,
): StyleProp<ViewStyle> {
  return [styles.row, fontScale >= 1.5 && styles.stacked];
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "center",
  },
});
