import React, { useCallback, useEffect, useState } from "react";
import {
  Modal,
  StatusBar,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
} from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { sendEmailVerification } from "firebase/auth";
import * as Device from "expo-device";
import type { HomeProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { config } from "../../Constants/env";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ReadFeedback, useReducedMotion } from "../../components/SharedState";
import { useAuthUid } from "../../api/auth";
import { useTheme } from "../../theme/ThemeProvider";
import { useUnreadNotifications } from "../social/notificationHooks";
import { HomePassportHighlights } from "./HomePassportHighlights";
import { HomeArtwork } from "./HomeArtwork";
import { homeKeys } from "./keys";
import { homeApi, useHomeSummary } from "./hooks";

async function registerForPushNotificationsAsync() {
  if (!Device.isDevice) return;
  const Notifications = await import("expo-notifications");
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    const permission = await Notifications.requestPermissionsAsync();
    if (permission.status !== "granted") return;
  }
  return (
    await Notifications.getExpoPushTokenAsync({
      projectId: config.expoProjectId,
    })
  ).data;
}

const HomeScreen = (props: HomeProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const { user } = useAuthContext();
  const isFocused = useIsFocused();
  const uid = useAuthUid();
  const queryClient = useQueryClient();
  const summary = useHomeSummary();
  const { data: unread } = useUnreadNotifications();
  const unreadCount = unread?.unViewedCount ?? 0;
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.4 || width < 340;
  const displayStyle = {
    ...theme.displayTextStyle,
  };
  const [verificationDismissed, setVerificationDismissed] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationError, setVerificationError] = useState(false);

  const triedCount = summary.data?.triedCount ?? 0;
  const likedCount = summary.data?.likedCount ?? 0;
  const badgeCount = summary.data?.badgeCount ?? 0;
  const needsEmailVerification =
    Boolean(user && !user.emailVerified) && !verificationDismissed;
  const userId = user?.uid;

  useFocusEffect(
    useCallback(() => {
      if (uid)
        void queryClient.invalidateQueries({ queryKey: homeKeys.summary(uid) });
    }, [queryClient, uid]),
  );

  useEffect(() => {
    if (!userId || !Device.isDevice) return;
    registerForPushNotificationsAsync()
      .then((token) => (token ? homeApi.registerPushToken(token) : undefined))
      .catch(() => {
        // Push setup is optional; the signed-in experience remains usable.
      });
  }, [userId]);

  const navigateTo = (
    screen:
      | "SearchBeers"
      | "AllCollections"
      | "YourBeers"
      | "YourBadges"
      | "Friends"
      | "Notifications"
      | "Profile",
  ) => {
    if (screen === "SearchBeers")
      navigation.navigate("DiscoverTab", { screen: "SearchBeers", pop: true });
    else if (screen === "YourBeers")
      navigation.navigate("PassportTab", { screen: "YourBeers", pop: true });
    else if (screen === "Notifications")
      navigation.navigate("ActivityTab", {
        screen: "Notifications",
        pop: true,
      });
    else navigation.navigate(screen);
  };

  const handleVerifyEmail = async () => {
    if (!user) return;
    setVerificationError(false);
    try {
      await sendEmailVerification(user);
      setVerificationSent(true);
    } catch {
      setVerificationError(true);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      {isFocused && (
        <StatusBar
          barStyle={theme.mode === "dark" ? "light-content" : "dark-content"}
        />
      )}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.page}>
          <View style={[styles.topBar, stacked && styles.topBarStack]}>
            <View style={[styles.brand, stacked && styles.brandStack]}>
              <HomeArtwork name="compass" size={40} />
              <AppText
                variant="title"
                color="title"
                adjustsFontSizeToFit={stacked}
                numberOfLines={stacked ? 2 : undefined}
                style={[displayStyle, styles.wordmark]}
              >
                Beer Passport
              </AppText>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  unreadCount > 0
                    ? `Open notifications, ${unreadCount} unread`
                    : "Open notifications"
                }
                onPress={() => navigateTo("Notifications")}
                style={({ pressed }) => [
                  styles.iconButton,
                  { opacity: pressed ? theme.interactionOpacity.pressed : 1 },
                ]}
              >
                <Ionicons
                  name="notifications-outline"
                  size={24}
                  color={theme.colors.title}
                />
                {unreadCount > 0 && (
                  <View
                    style={[
                      styles.unreadBadge,
                      { backgroundColor: theme.colors.danger },
                    ]}
                    accessible={false}
                  >
                    <AppText
                      variant="bodySmall"
                      color="dangerText"
                      weight="bold"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </AppText>
                  </View>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                testID="home-profile"
                accessibilityLabel="Open your profile"
                onPress={() => navigateTo("Profile")}
                style={({ pressed }) => [
                  styles.iconButton,
                  { opacity: pressed ? theme.interactionOpacity.pressed : 1 },
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={25}
                  color={theme.colors.title}
                />
              </Pressable>
            </View>
          </View>

          <Card
            color="surface"
            elevation="none"
            radius="xl"
            padding="xl"
            style={[styles.heroCard, { borderColor: theme.colors.borderMuted }]}
          >
            <View style={[styles.heroRow, stacked && styles.heroStack]}>
              <View style={[styles.heroCopy, stacked && styles.heroCopyStack]}>
                <AppText
                  variant="display"
                  color="title"
                  accessibilityRole="header"
                  adjustsFontSizeToFit={stacked}
                  numberOfLines={stacked ? 2 : undefined}
                  style={displayStyle}
                >
                  Welcome back
                </AppText>
                <AppText color="textSecondary">
                  Explore new beers and build your personal beer passport.
                </AppText>
              </View>
              <HomeArtwork
                name="ship"
                size={
                  stacked
                    ? 120
                    : Math.min(
                        200,
                        Math.round(Math.min(width - 72, 660) * 0.43),
                      )
                }
              />
            </View>
            <Pressable
              accessibilityRole="button"
              testID="home-discover"
              accessibilityLabel="Discover beer"
              onPress={() => navigateTo("SearchBeers")}
              style={({ pressed }) => [
                styles.discover,
                {
                  backgroundColor: theme.colors.accentEarned,
                  opacity: pressed ? theme.interactionOpacity.pressed : 1,
                },
              ]}
            >
              <Ionicons
                name="search-outline"
                size={22}
                color={theme.colors.accentEarnedText}
              />
              <AppText
                variant="button"
                color="accentEarnedText"
                style={styles.discoverLabel}
              >
                Discover beer
              </AppText>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.accentEarnedText}
              />
            </Pressable>
          </Card>

          <View style={styles.section}>
            <AppText
              variant="title"
              color="title"
              accessibilityRole="header"
              style={displayStyle}
            >
              Your passport
            </AppText>
            <Card color="surface" elevation="none" radius="xl" padding="lg">
              <View style={[styles.statsRow, stacked && styles.statsStack]}>
                {(
                  [
                    {
                      name: "tried",
                      label: "Tried",
                      count: triedCount,
                      route: "YourBeers",
                    },
                    {
                      name: "likes",
                      label: "Likes",
                      count: likedCount,
                      route: "YourBeers",
                    },
                    {
                      name: "badges",
                      label: "Badges",
                      count: badgeCount,
                      route: "YourBadges",
                    },
                  ] as const
                ).map(({ name, label, count, route }, index) => (
                  <React.Fragment key={name}>
                    {index > 0 && (
                      <View
                        style={[
                          stacked
                            ? styles.horizontalDivider
                            : styles.statDivider,
                          { backgroundColor: theme.colors.borderMuted },
                        ]}
                      />
                    )}
                    <Pressable
                      testID={`home-stat-${name}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${label}, ${summary.isPending || summary.isError ? "unavailable" : count}`}
                      onPress={() => {
                        if (route === "YourBadges") navigateTo(route);
                        else
                          navigation.navigate("PassportTab", {
                            screen: "YourBeers",
                            params: {
                              section: name === "likes" ? "liked" : "tried",
                            },
                            pop: true,
                          });
                      }}
                      style={({ pressed }) => [
                        styles.statItem,
                        stacked && styles.statStackItem,
                        {
                          opacity: pressed
                            ? theme.interactionOpacity.pressed
                            : 1,
                        },
                      ]}
                    >
                      <HomeArtwork name={name} size={48} />
                      <AppText variant="title" color="title" align="center">
                        {summary.data === undefined ? "—" : String(count)}
                      </AppText>
                      <AppText
                        variant="bodySmall"
                        color="textSecondary"
                        align="center"
                      >
                        {label}
                      </AppText>
                    </Pressable>
                  </React.Fragment>
                ))}
              </View>
              <ReadFeedback
                query={summary}
                label="passport totals"
                onRetry={() => void summary.refetch()}
              />
            </Card>
          </View>

          <HomePassportHighlights
            hasEmptyPassport={Boolean(
              summary.data &&
              !summary.isError &&
              triedCount === 0 &&
              likedCount === 0 &&
              badgeCount === 0,
            )}
            openCollection={(id) =>
              navigation.navigate("Collection", { collection_id: id })
            }
            exploreCollections={() => navigateTo("AllCollections")}
            openBadges={() => navigateTo("YourBadges")}
          />

          {(
            [
              {
                label: "Collections",
                icon: "albums-outline",
                route: "AllCollections",
              },
              { label: "Friends", icon: "people-outline", route: "Friends" },
            ] as const
          ).map(({ label, icon, route }) => (
            <Pressable
              key={route}
              accessibilityRole="button"
              onPress={() => navigateTo(route)}
              style={({ pressed }) => [
                styles.secondaryLink,
                {
                  borderColor: theme.colors.divider,
                  opacity: pressed ? theme.interactionOpacity.pressed : 1,
                },
              ]}
            >
              <Ionicons name={icon} size={20} color={theme.colors.title} />
              <AppText
                color="title"
                weight="semibold"
                style={styles.secondaryLabel}
              >
                {label}
              </AppText>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.colors.textSecondary}
              />
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Modal
        animationType={reducedMotion ? "none" : "fade"}
        transparent
        visible={needsEmailVerification}
        onRequestClose={() => setVerificationDismissed(true)}
      >
        <View
          style={[styles.modalScrim, { backgroundColor: theme.colors.overlay }]}
        >
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
          >
            <Card
              color="surface"
              elevation="raised"
              radius="xl"
              padding="xxxl"
              style={styles.modalCard}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss email verification"
                onPress={() => setVerificationDismissed(true)}
                style={styles.modalClose}
              >
                <Ionicons
                  name="close"
                  accessible={false}
                  size={22}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
              <Ionicons
                name="mail-open-outline"
                size={34}
                color={theme.colors.highlight}
              />
              <AppText
                variant="title"
                color="title"
                accessibilityRole="header"
                style={styles.modalTitle}
              >
                Keep your account safe
              </AppText>
              <AppText variant="body" color="textSecondary" align="center">
                Verify your email so you can recover your passport if you change
                devices.
              </AppText>
              {verificationSent ? (
                <AppText
                  variant="body"
                  color="highlight"
                  weight="semibold"
                  style={styles.modalMessage}
                >
                  Check your inbox for the verification link.
                </AppText>
              ) : (
                <Button
                  label={
                    verificationError ? "Try again" : "Send verification email"
                  }
                  accessibilityLabel="Send an account verification email"
                  variant="highlight"
                  onPress={() => void handleVerifyEmail()}
                  style={styles.modalAction}
                />
              )}
            </Card>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { alignItems: "center" },
  page: {
    width: "100%",
    maxWidth: 760,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 20,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  topBarStack: { flexDirection: "column", alignItems: "flex-start" },
  brandStack: {
    alignSelf: "stretch",
    flexDirection: "column",
    alignItems: "flex-start",
    flexGrow: 0,
  },
  brand: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  wordmark: { flexShrink: 1 },
  headerActions: { alignItems: "center", flexDirection: "row", gap: 3 },
  unreadBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 20,
    borderRadius: 12,
    alignItems: "center",
    paddingHorizontal: 4,
  },
  iconButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    minWidth: 48,
  },
  heroCard: { borderWidth: StyleSheet.hairlineWidth, gap: 16 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  heroStack: { flexDirection: "column", alignItems: "flex-start" },
  heroCopy: { flex: 1, flexShrink: 1, gap: 6 },
  heroCopyStack: { flex: 0, alignSelf: "stretch" },
  discover: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  discoverLabel: { flex: 1 },
  section: { gap: 10 },
  statsRow: { flexDirection: "row", alignItems: "stretch" },
  statsStack: { flexDirection: "column" },
  statItem: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 4,
    gap: 3,
  },
  statStackItem: {
    flex: 0,
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: 12,
  },
  statDivider: { width: StyleSheet.hairlineWidth },
  horizontalDivider: { height: StyleSheet.hairlineWidth },
  retryRow: { minHeight: 48, justifyContent: "center" },
  secondaryLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 48,
    paddingVertical: 8,
  },
  secondaryLabel: { flex: 1 },
  modalScrim: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  modalScroll: { maxHeight: "100%", width: "100%" },
  modalScrollContent: { alignItems: "center" },
  modalCard: { alignItems: "center", maxWidth: 420, width: "100%" },
  modalClose: {
    alignSelf: "flex-end",
    minHeight: 48,
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: { marginTop: 12, marginBottom: 8, textAlign: "center" },
  modalMessage: { marginTop: 16, textAlign: "center" },
  modalAction: { alignSelf: "stretch", marginTop: 18 },
});
