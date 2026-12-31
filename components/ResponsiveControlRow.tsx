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
  const { fontScale, width } = useWindowDimensions();

  return (
    <View testID={testID} style={responsiveControlRowStyle(fontScale, width)}>
      {children}
    </View>
  );
}

/** Stack competing controls on compact screens as text grows. */
export function shouldStackControls(fontScale: number, width: number): boolean {
  return fontScale >= 1.5 || (width <= 390 && fontScale >= 1.25);
}

export function useStackedControls(): boolean {
  const { fontScale, width } = useWindowDimensions();
  return shouldStackControls(fontScale, width);
}

export function responsiveControlRowStyle(
  fontScale: number,
  width: number,
): StyleProp<ViewStyle> {
  const shouldStack = shouldStackControls(fontScale, width);
  return [styles.row, shouldStack && styles.stacked];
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
