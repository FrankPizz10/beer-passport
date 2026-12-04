/**
 * Shared marker components for composition tests.
 *
 * A marker renders its children inside a View carrying the given
 * testID, standing in for a real provider so a test can assert the
 * rendered ancestry of the provider tree. Kept in a real module (not
 * inline in jest.mock factories) because Jest factories may not
 * reference out-of-scope variables; tests require this module from
 * inside their factories.
 */
import React, { type ReactNode } from "react";
import { View } from "react-native";

export function mockMarker(testID: string) {
  return function Marker({ children }: { children?: ReactNode }) {
    return <View testID={testID}>{children}</View>;
  };
}

/** A marker that renders no children (e.g. the deep-link intake). */
export function mockLeaf(testID: string) {
  return function Leaf() {
    return <View testID={testID} />;
  };
}

/** Stand-in for monitoring/ErrorBoundary's AppErrorBoundary. */
export function MockBoundary({
  boundaryName,
  children,
}: {
  boundaryName: string;
  children?: ReactNode;
}) {
  return <View testID={`boundary-${boundaryName}`}>{children}</View>;
}
