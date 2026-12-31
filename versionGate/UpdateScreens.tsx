/**
 * Version-gate screens (P0.3a; styling migrated in P0.10): the
 * blocking required-update screen and the dismissible
 * optional-update banner.
 *
 * These are utility surfaces, deliberately minimal. Since P0.10
 * they are built from the shared primitives (Button, AppText, Card)
 * and consume semantic theme roles only — no palette constants or
 * color literals remain in this file, so an appearance change is a
 * provider-level event for these screens. Every style value
 * resolves (through the light theme) to exactly the value the
 * pre-migration StyleSheet used; the parity is pinned by the Jest
 * suites. Accessibility is part of the contract: headings are
 * exposed as headers, body copy is plain readable text, and every
 * action is a labelled button with at least a 48pt touch target.
 */
import React from "react";
import { ActivityIndicator, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { useTheme, type Theme } from "../theme";
import type { VersionPolicy } from "./policy";

function centeredStyle(theme: Theme): ViewStyle {
  return {
    flex: 1,
    backgroundColor: theme.colors.background,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.spacing.xxxxl,
  };
}

/** Neutral view shown while the first policy evaluation is running. */
export function GateCheckingView() {
  const theme = useTheme();
  return (
    <View
      style={centeredStyle(theme)}
      accessible
      accessibilityLabel="Checking for required updates"
    >
      <AppText
        variant="display"
        color="title"
        accessibilityRole="header"
        style={{
          marginBottom: theme.spacing.xxxl,
          fontFamily: theme.fontFamilies.display,
          fontWeight: theme.fontWeights.regular,
        }}
      >
        Beer Passport
      </AppText>
      <ActivityIndicator
        size="large"
        color={theme.colors.title}
        accessibilityLabel="Loading"
      />
    </View>
  );
}

interface UpdateRequiredScreenProps {
  policy: VersionPolicy;
  installedVersion: string;
  /** Re-run the policy evaluation (e.g. after returning from the store). */
  onRecheck: () => void;
  rechecking: boolean;
  /** Open the store listing. Injected for testability. */
  onUpdate: () => void;
}

/**
 * Blocking screen for the below-minimum state. It replaces the whole
 * app UI: while it is shown, the navigation tree (and therefore deep
 * link handling) is not mounted at all.
 */
export function UpdateRequiredScreen({
  policy,
  installedVersion,
  onRecheck,
  rechecking,
  onUpdate,
}: UpdateRequiredScreenProps) {
  const theme = useTheme();
  return (
    <View style={centeredStyle(theme)}>
      <AppText
        variant="title"
        color="title"
        align="center"
        accessibilityRole="header"
        style={{ marginBottom: theme.spacing.xl }}
      >
        Update required
      </AppText>
      <AppText
        variant="body"
        align="center"
        // 28 is an off-scale spacing value kept from the original
        // screen; spacing tokens cover the scale in theme/tokens.ts
        // and off-scale values stay local (docs/architecture.md).
        style={{ marginBottom: 28 }}
      >
        This version of Beer Passport ({installedVersion}) is no longer
        supported. Please update to version {policy.minimumVersion} or newer to
        keep using the app.
      </AppText>
      {policy.updateUrl !== "" && (
        <Button
          variant="primary"
          label="Update now"
          onPress={onUpdate}
          accessibilityLabel="Update Beer Passport in the app store"
          style={{
            minWidth: theme.sizing.buttonMinWidth,
            marginBottom: theme.spacing.lg,
          }}
        />
      )}
      <Button
        variant="ghost"
        label="I updated, check again"
        onPress={onRecheck}
        loading={rechecking}
        accessibilityLabel="Check again to see if the app has been updated"
        loadingAccessibilityLabel="Checking"
        style={{ minWidth: theme.sizing.buttonMinWidth }}
      />
    </View>
  );
}

interface UpdateAvailableBannerProps {
  policy: VersionPolicy;
  onUpdate: () => void;
  onDismiss: () => void;
}

/**
 * Non-blocking nudge for the between-minimum-and-latest state. It
 * overlays the app without taking it over; dismissing hides it for
 * the current `latest_version` only.
 */
export function UpdateAvailableBanner({
  policy,
  onUpdate,
  onDismiss,
}: UpdateAvailableBannerProps) {
  const theme = useTheme();
  return (
    <Card
      color="surface"
      elevation="raised"
      radius="lg"
      padding="xl"
      accessibilityLabel="An app update is available"
      style={{
        position: "absolute",
        left: theme.spacing.xl,
        right: theme.spacing.xl,
        bottom: theme.spacing.xxxl,
        borderColor: theme.colors.title,
        borderWidth: theme.borderWidths.thin,
      }}
    >
      <AppText variant="bodySmall" style={{ marginBottom: theme.spacing.lg }}>
        Beer Passport {policy.latestVersion} is available. Update for the latest
        beers and fixes.
      </AppText>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          alignItems: "center",
        }}
      >
        {policy.updateUrl !== "" && (
          <Button
            variant="primary"
            label="Update"
            onPress={onUpdate}
            accessibilityLabel="Update Beer Passport in the app store"
            style={{
              marginRight: theme.spacing.sm,
              paddingHorizontal: theme.spacing.xxl,
              paddingVertical: theme.spacing.md,
            }}
          />
        )}
        <Button
          variant="ghost"
          label="Not now"
          onPress={onDismiss}
          accessibilityLabel="Dismiss the update reminder"
          style={{
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
          }}
        />
      </View>
    </Card>
  );
}
