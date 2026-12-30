import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Image,
  View,
  type ImageSourcePropType,
} from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Card } from "./Card";

// The approved SS masters and existing UI/AV derivatives. Artwork is decorative;
// the adjacent text and actions carry the state.
const art = {
  error: [
    require("../assets/heritage/shared-states/ss01-day.png"),
    require("../assets/heritage/shared-states/ss01-night.png"),
  ],
  retry: [
    require("../assets/heritage/shared-states/ss02-day.png"),
    require("../assets/heritage/shared-states/ss02-night.png"),
  ],
  offline: [
    require("../assets/heritage/shared-states/ss03-day.png"),
    require("../assets/heritage/shared-states/ss03-night.png"),
  ],
  empty: [
    require("../assets/heritage/home/ui01-day.png"),
    require("../assets/heritage/home/ui01-night.png"),
  ],
  beer: [
    require("../assets/heritage/home/av10-day.png"),
    require("../assets/heritage/home/av10-night.png"),
  ],
  plane: [
    require("../assets/heritage/passport/plane-day.png"),
    require("../assets/heritage/passport/plane-night.png"),
  ],
} satisfies Record<string, [ImageSourcePropType, ImageSourcePropType]>;

export function StateArtwork({
  name,
  size = 64,
}: {
  name: keyof typeof art;
  size?: number;
}) {
  const { mode } = useTheme();
  return (
    <Image
      testID={`shared-artwork-${name}`}
      source={art[name][mode === "light" ? 0 : 1]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}

/** A failed or paused refresh never replaces an existing query result. */
export function readPresentation(query: {
  data: unknown;
  isPending: boolean;
  isPaused: boolean;
  isError: boolean;
}): { content: boolean; issue?: "offline" | "error"; loading: boolean } {
  const content = query.data !== undefined;
  const issue = query.isPaused
    ? "offline"
    : query.isError
      ? "error"
      : undefined;
  return { content, issue, loading: !content && !issue && query.isPending };
}

export function useReducedMotion() {
  // Avoid animation until the system preference is known.
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let live = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        changed = true;
        if (live) setReduced(value);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (live && !changed) setReduced(value);
      })
      .catch(() => {});
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

export function StateSkeleton({
  label,
  rows = 2,
}: {
  label: string;
  rows?: number;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.55,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reduced]);
  return (
    <View
      accessibilityLabel={label}
      accessible
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
      style={{ gap: theme.spacing.md, paddingVertical: theme.spacing.lg }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View
          style={{
            height: theme.borderWidths.thin * 2,
            backgroundColor: theme.colors.accentEarnedLine,
            marginBottom: theme.spacing.md,
          }}
        />
        <Animated.View style={{ opacity, gap: theme.spacing.md }}>
          {Array.from({ length: rows }, (_, index) => (
            <View
              key={index}
              style={{
                flexDirection: "row",
                gap: theme.spacing.md,
                alignItems: "center",
              }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: theme.radii.md,
                  backgroundColor: theme.colors.surfaceMuted,
                }}
              />
              <View style={{ flex: 1, gap: theme.spacing.sm }}>
                <View
                  style={{
                    height: theme.spacing.lg,
                    width: "70%",
                    borderRadius: theme.radii.sm,
                    backgroundColor: theme.colors.borderMuted,
                  }}
                />
                <View
                  style={{
                    height: theme.spacing.sm,
                    width: "45%",
                    borderRadius: theme.radii.sm,
                    backgroundColor: theme.colors.surfaceMuted,
                  }}
                />
              </View>
            </View>
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

export function SharedState({
  kind,
  title,
  detail,
  action,
  secondary,
  artwork,
}: {
  kind: "empty" | "offline" | "error";
  title: string;
  detail: string;
  action?: {
    label: string;
    accessibilityLabel?: string;
    onPress: () => void;
    busy?: boolean;
  };
  secondary?: { label: string; onPress: () => void };
  artwork?: keyof typeof art;
}) {
  const theme = useTheme();
  return (
    <Card
      color="surface"
      elevation="none"
      radius="xl"
      padding="xxl"
      style={{ alignItems: "center", gap: theme.spacing.md }}
    >
      <StateArtwork name={artwork ?? kind} />
      <AppText
        variant="title"
        color="title"
        align="center"
        accessibilityRole="header"
        style={{ fontFamily: theme.fontFamilies.display, fontWeight: "normal" }}
      >
        {title}
      </AppText>
      <AppText color="textSecondary" align="center">
        {detail}
      </AppText>
      {action && (
        <Button
          variant="highlight"
          label={action.label}
          icon={
            action.label === "Try again" || action.label === "Retry" ? (
              <StateArtwork name="retry" size={24} />
            ) : undefined
          }
          accessibilityLabel={action.accessibilityLabel ?? action.label}
          onPress={action.onPress}
          loading={action.busy}
        />
      )}
      {secondary && (
        <Button
          variant="ghost"
          label={secondary.label}
          accessibilityLabel={secondary.label}
          onPress={secondary.onPress}
        />
      )}
    </Card>
  );
}

/** An inline notice leaves the last confirmed content in place. */
export function RefreshNotice({
  offline,
  onRetry,
  busy = false,
}: {
  offline: boolean;
  onRetry: () => void;
  busy?: boolean;
}) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite">
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={{ gap: theme.spacing.sm }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.md,
          }}
        >
          <StateArtwork name={offline ? "offline" : "error"} size={40} />
          <View style={{ flex: 1 }}>
            <AppText color="title" weight="semibold">
              {offline ? "You’re offline" : "Couldn’t refresh"}
            </AppText>
            <AppText color="textSecondary">
              Your last loaded information is still shown.
            </AppText>
          </View>
        </View>
        <Button
          variant="ghost"
          label="Try again"
          icon={<StateArtwork name="retry" size={24} />}
          accessibilityLabel="Retry refresh"
          onPress={onRetry}
          loading={busy}
        />
      </Card>
    </View>
  );
}

export function ReadFeedback({
  query,
  label,
  onRetry,
  onBack,
  retryLabel,
}: {
  query: {
    data: unknown;
    isPending: boolean;
    isPaused: boolean;
    isError: boolean;
    isFetching: boolean;
  };
  label: string;
  onRetry: () => void;
  onBack?: () => void;
  retryLabel?: string;
}) {
  const state = readPresentation(query);
  if (state.loading) return <StateSkeleton label={`Loading ${label}`} />;
  if (!state.issue) return null;
  const offline = state.issue === "offline";
  if (state.content)
    return (
      <RefreshNotice
        offline={offline}
        onRetry={onRetry}
        busy={query.isFetching && !query.isPaused}
      />
    );
  return (
    <View accessibilityLiveRegion="polite">
      <SharedState
        kind={offline ? "offline" : "error"}
        title={offline ? "You’re offline" : `Couldn’t load ${label}`}
        detail={
          offline
            ? "Reconnect to load this information, then try again."
            : "Check your connection and try again."
        }
        action={{
          label: "Try again",
          accessibilityLabel: retryLabel ?? `Retry loading ${label}`,
          onPress: onRetry,
          busy: query.isFetching && !query.isPaused,
        }}
        secondary={onBack ? { label: "Go back", onPress: onBack } : undefined}
      />
    </View>
  );
}

export function SuccessNotice({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.success,
        borderWidth: theme.borderWidths.thin,
        borderRadius: theme.radii.md,
        padding: theme.spacing.lg,
      }}
    >
      <AppText color="success" weight="semibold">
        {children}
      </AppText>
    </View>
  );
}
