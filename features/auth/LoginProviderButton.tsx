import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { AppText } from "../../components/AppText";
import { useTheme } from "../../theme/ThemeProvider";
import { loadProviderButtons } from "../../auth/providersClient";

type NativeButtons = Awaited<ReturnType<typeof loadProviderButtons>>;

export function LoginProviderButton({
  provider,
  disabled,
  loading,
  onPress,
}: {
  provider: "google" | "apple";
  disabled: boolean;
  loading: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const [buttons, setButtons] = useState<NativeButtons | null>(null);
  useEffect(() => {
    let active = true;
    // Native modules may be absent from an older development binary.
    loadProviderButtons?.()
      .then((value) => {
        if (active) setButtons(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const label =
    provider === "google" ? "Continue with Google" : "Continue with Apple";
  const Apple = buttons?.Apple;
  if (
    provider === "apple" &&
    Apple &&
    buttons?.appleStyles &&
    buttons.appleTypes &&
    !disabled &&
    !loading
  ) {
    return (
      <Apple
        buttonType={buttons.appleTypes.CONTINUE}
        buttonStyle={
          theme.mode === "dark"
            ? buttons.appleStyles.BLACK
            : buttons.appleStyles.WHITE_OUTLINE
        }
        cornerRadius={theme.radii.md}
        style={styles.apple}
        onPress={onPress}
        accessibilityLabel={label}
      />
    );
  }
  const Google = buttons?.Google;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        {
          borderColor: theme.colors.border,
          borderRadius: theme.radii.md,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={theme.colors.title} />
      ) : (
        <>
          {provider === "google" && Google ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.google}
            >
              <Google size={Google.Size.Icon} color="light" />
            </View>
          ) : null}
          <AppText variant="button" color="title">
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  apple: { width: "100%", height: 52 },
  google: {
    width: 32,
    height: 32,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
