import React, { type ReactNode } from "react";
import {
  StyleSheet,
  TextInput,
  Pressable,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "../../components/AppText";
import { StackScreenHeader } from "../../components/StackScreenHeader";
import { useStackedControls } from "../../components/ResponsiveControlRow";
import { ScreenLayout } from "../../components/ScreenLayout";
import { HomeArtwork } from "../home/HomeArtwork";

export function AuthPage({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const stacked = useStackedControls();
  return (
    <ScreenLayout
      containerStyle={{ backgroundColor: theme.colors.background }}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.page}
      keyboardDismissMode="none"
      testID="auth-page-scroll-view"
    >
      <View style={{ alignItems: "center" }}>
        <HomeArtwork name="compass" size={48} />
      </View>
      {/* Decorative wordmark stays compact; the meaningful title below scales. */}
      <AppText
        variant="display"
        color="title"
        align="center"
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={[
          styles.wordmark,
          {
            fontFamily: theme.fontFamilies.display,
            fontWeight: theme.fontWeights.regular,
          },
        ]}
      >
        Beer Passport
      </AppText>
      <View
        style={[
          styles.rule,
          { backgroundColor: theme.colors.accentEarnedLine },
        ]}
      />
      {onBack ? (
        <StackScreenHeader title={title} backLabel="Go back" onBack={onBack} />
      ) : (
        <AppText
          variant="title"
          color="title"
          align="center"
          accessibilityRole="header"
          adjustsFontSizeToFit={stacked}
          numberOfLines={stacked ? 3 : undefined}
          style={[
            styles.title,
            {
              fontFamily: theme.fontFamilies.display,
              fontWeight: theme.fontWeights.regular,
            },
          ]}
        >
          {title}
        </AppText>
      )}
      {children}
    </ScreenLayout>
  );
}

export function AuthField({
  label,
  error,
  secureTextEntry,
  keyboardType,
  inputRef,
  leading,
  visibilityIcon,
  ...props
}: TextInputProps & {
  label: string;
  error?: string;
  keyboardType?: KeyboardTypeOptions;
  inputRef?: React.Ref<React.ElementRef<typeof TextInput>>;
  leading?: ReactNode;
  visibilityIcon?: (visible: boolean) => ReactNode;
}) {
  const theme = useTheme();
  const [visible, setVisible] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={styles.field}>
      <AppText
        variant="bodySmall"
        color="textPrimary"
        weight="semibold"
        style={styles.label}
      >
        {label}
      </AppText>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: theme.colors.surface,
            borderColor: error
              ? theme.colors.danger
              : focused
                ? theme.colors.accentEarnedLine
                : theme.colors.inputBorder,
          },
        ]}
      >
        {leading}
        <TextInput
          {...props}
          ref={inputRef}
          accessibilityLabel={label}
          accessibilityHint={error}
          style={[styles.input, { color: theme.colors.textPrimary }]}
          placeholderTextColor={theme.colors.inputPlaceholder}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry && !visible}
          autoCapitalize={props.autoCapitalize ?? "none"}
          autoCorrect={false}
          returnKeyType={props.returnKeyType ?? "next"}
          selectionColor={theme.colors.title}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
        />
        {secureTextEntry && (
          <Pressable
            style={styles.togglePressable}
            onPress={() => setVisible(!visible)}
            accessibilityRole="button"
            accessibilityLabel={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            accessibilityState={{ selected: visible }}
          >
            {visibilityIcon ? (
              visibilityIcon(visible)
            ) : (
              <AppText color="title" style={styles.toggle}>
                {visible ? "Hide" : "Show"}
              </AppText>
            )}
          </Pressable>
        )}
      </View>
      {error ? (
        <AppText variant="bodySmall" color="danger" accessibilityRole="text">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export const authStyles = StyleSheet.create({
  actions: { width: "100%", gap: 8, marginTop: 12 },
  body: { width: "100%", maxWidth: 440, alignSelf: "center", gap: 12 },
  link: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  notice: { padding: 12, borderRadius: 8 },
});

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    alignItems: "stretch",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  wordmark: { marginBottom: 10 },
  rule: { width: 72, height: 1, alignSelf: "center", marginBottom: 18 },
  title: { marginBottom: 20 },
  field: { gap: 6 },
  label: { marginLeft: 2 },
  inputWrap: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 10,
    fontSize: 16,
  },
  togglePressable: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  toggle: { textAlign: "center" },
});
