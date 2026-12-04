/**
 * Version-gate screens (P0.3a): the blocking required-update screen
 * and the dismissible optional-update banner.
 *
 * These are utility surfaces, deliberately minimal and consistent with
 * the app's existing visual language (brand navy/red from
 * Styles/colors.ts, plain React Native primitives like the rest of
 * V1). Accessibility is part of the contract: headings are exposed as
 * headers, body copy is plain readable text, and every action is a
 * labelled button with at least a 48pt touch target.
 */
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BackgroundColor, ButtonColor, TitleColor } from "../Styles/colors";
import type { VersionPolicy } from "./policy";

/** Neutral view shown while the first policy evaluation is running. */
export function GateCheckingView() {
  return (
    <View
      style={styles.centered}
      accessible
      accessibilityLabel="Checking for required updates"
    >
      <Text style={styles.appName} accessibilityRole="header">
        BEER PASSPORT
      </Text>
      <ActivityIndicator
        size="large"
        color={TitleColor}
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
  return (
    <View style={styles.centered}>
      <Text style={styles.title} accessibilityRole="header">
        Update required
      </Text>
      <Text style={styles.body}>
        This version of Beer Passport ({installedVersion}) is no longer
        supported. Please update to version {policy.minimumVersion} or newer to
        keep using the app.
      </Text>
      {policy.updateUrl !== "" && (
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={onUpdate}
          accessibilityRole="button"
          accessibilityLabel="Update Beer Passport in the app store"
        >
          <Text style={styles.primaryButtonText}>Update now</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.secondaryButton}
        onPress={onRecheck}
        disabled={rechecking}
        accessibilityRole="button"
        accessibilityLabel="Check again to see if the app has been updated"
      >
        {rechecking ? (
          <ActivityIndicator color={TitleColor} accessibilityLabel="Checking" />
        ) : (
          <Text style={styles.secondaryButtonText}>I updated, check again</Text>
        )}
      </TouchableOpacity>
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
  return (
    <View style={styles.banner} accessibilityLabel="An app update is available">
      <Text style={styles.bannerText}>
        Beer Passport {policy.latestVersion} is available. Update for the latest
        beers and fixes.
      </Text>
      <View style={styles.bannerActions}>
        {policy.updateUrl !== "" && (
          <TouchableOpacity
            style={styles.bannerUpdateButton}
            onPress={onUpdate}
            accessibilityRole="button"
            accessibilityLabel="Update Beer Passport in the app store"
          >
            <Text style={styles.primaryButtonText}>Update</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.bannerDismissButton}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss the update reminder"
        >
          <Text style={styles.secondaryButtonText}>Not now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: BackgroundColor,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  appName: {
    fontSize: 28,
    fontWeight: "bold",
    color: TitleColor,
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: TitleColor,
    marginBottom: 16,
    textAlign: "center",
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 28,
  },
  primaryButton: {
    backgroundColor: ButtonColor,
    borderRadius: 8,
    minHeight: 48,
    minWidth: 200,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 12,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
  },
  secondaryButton: {
    minHeight: 48,
    minWidth: 200,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: TitleColor,
    fontSize: 16,
    fontWeight: "600",
  },
  banner: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: BackgroundColor,
    borderColor: TitleColor,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  bannerText: {
    fontSize: 15,
    lineHeight: 20,
    marginBottom: 12,
  },
  bannerActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  bannerUpdateButton: {
    backgroundColor: ButtonColor,
    borderRadius: 8,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginRight: 8,
  },
  bannerDismissButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
