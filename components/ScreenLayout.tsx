import React, { type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

interface ScreenLayoutProps {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  edges?: Edge[];
  keyboardAvoiding?: boolean;
  keyboardVerticalOffset?: number;
  testID?: string;
}

/** Shared scrollable screen surface with safe-area and keyboard handling. */
export function ScreenLayout({
  children,
  contentContainerStyle,
  style,
  containerStyle,
  edges = ["top", "right", "bottom", "left"],
  keyboardAvoiding = true,
  keyboardVerticalOffset = 0,
  testID,
}: ScreenLayoutProps) {
  const content = (
    <ScrollView
      style={[{ flex: 1 }, style]}
      contentContainerStyle={contentContainerStyle}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      testID={testID}
    >
      {children}
    </ScrollView>
  );

  return (
    <SafeAreaView
      testID={testID ? `${testID}-safe-area` : undefined}
      style={[{ flex: 1 }, containerStyle]}
      edges={edges}
    >
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={keyboardVerticalOffset}
          testID={testID ? `${testID}-keyboard-avoiding-view` : undefined}
        >
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}
