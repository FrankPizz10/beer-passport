import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  StatusBar,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
} from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { sendEmailVerification } from "firebase/auth";
import * as Device from "expo-device";
import type { HomeProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { config } from "../../Constants/env";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { useAuthUid } from "../../api/auth";
import { useTheme } from "../../theme/ThemeProvider";
import { useUnreadNotifications } from "../social/notificationHooks";
import { HomePassportHighlights } from "./HomePassportHighlights";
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
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: theme.colors.banner }]}>
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <Image
                source={require("../../assets/BeerIcon.png")}
                style={styles.brandIcon}
                accessible={false}
              />
              {/* Decorative brand wordmark, not user-facing content. */}
              <AppText
                variant="title"
                color="bannerText"
                maxFontSizeMultiplier={1}
                style={styles.wordmark}
              >
                BeerPassport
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
                  {
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="notifications-outline"
                  size={24}
                  color={theme.colors.bannerText}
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
                accessibilityLabel="Open your profile"
                onPress={() => navigateTo("Profile")}
                style={({ pressed }) => [
                  styles.iconButton,
                  {
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={25}
                  color={theme.colors.bannerText}
                />
              </Pressable>
            </View>
          </View>

          <AppText
            variant="display"
            color="bannerText"
            accessibilityRole="header"
            style={styles.heroTitle}
          >
            Welcome back!
          </AppText>
          <View style={styles.heroIntro}>
            <AppText color="bannerText" style={styles.heroCopy}>
              Explore new beers, grow your collection, and build your beer
              passport.
            </AppText>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <MaterialCommunityIcons
                name="lighthouse"
                size={65}
                color={theme.colors.accentEarned}
              />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Discover beer"
            onPress={() => navigateTo("SearchBeers")}
            style={({ pressed }) => [
              styles.discover,
              {
                backgroundColor: theme.colors.accentEarned,
                opacity: pressed ? 0.82 : 1,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={26}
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
              size={21}
              color={theme.colors.accentEarnedText}
            />
          </Pressable>
        </View>

        <View
          style={[styles.content, { backgroundColor: theme.colors.background }]}
        >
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

          <View style={styles.sectionHeading}>
            <View>
              <AppText variant="title" color="title" accessibilityRole="header">
                Your passport
              </AppText>
            </View>
            {summary.isPending && (
              <ActivityIndicator
                accessibilityLabel="Loading your passport totals"
                color={theme.colors.highlight}
                size="small"
              />
            )}
          </View>

          <Card
            color="surfaceMuted"
            elevation="none"
            radius="xl"
            padding="lg"
            style={styles.statsCard}
          >
            <Stat
              value={
                summary.isPending || summary.isError ? "—" : String(triedCount)
              }
              label="tried"
            />
            <View
              style={[
                styles.statDivider,
                { backgroundColor: theme.colors.borderMuted },
              ]}
            />
            <Stat
              value={
                summary.isPending || summary.isError ? "—" : String(likedCount)
              }
              label="favorites"
            />
            <View
              style={[
                styles.statDivider,
                { backgroundColor: theme.colors.borderMuted },
              ]}
            />
            <Stat
              value={
                summary.isPending || summary.isError ? "—" : String(badgeCount)
              }
              label="badges"
            />
          </Card>

          {summary.isError && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading passport totals"
              onPress={() => void summary.refetch()}
              style={styles.retryRow}
            >
              <AppText variant="bodySmall" color="danger">
                Your totals could not load. Tap to try again.
              </AppText>
            </Pressable>
          )}

          {(
            [
              {
                label: "Tried & favorites",
                icon: "bookmark-outline",
                route: "YourBeers",
              },
              {
                label: "Collections",
                icon: "albums-outline",
                route: "AllCollections",
              },
              { label: "Badges", icon: "ribbon-outline", route: "YourBadges" },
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
                  opacity: pressed ? 0.76 : 1,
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
        animationType="fade"
        transparent
        visible={needsEmailVerification}
        onRequestClose={() => setVerificationDismissed(true)}
      >
        <View
          style={[styles.modalScrim, { backgroundColor: theme.colors.overlay }]}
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
        </View>
      </Modal>
    </SafeAreaView>
  );
};

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.statItem}>
      <AppText variant="display" color="title" weight="bold">
        {value}
      </AppText>
      <AppText variant="bodySmall" color="textSecondary" align="center">
        {label}
      </AppText>
    </View>
  );
}

export default HomeScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: {
    marginTop: -22,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
  },
  hero: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 43 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  brand: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  brandIcon: { width: 34, height: 34, borderRadius: 10 },
  wordmark: {
    flexShrink: 1,
    fontSize: 24,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
  },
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
    height: 46,
    width: 46,
  },
  heroTitle: {
    fontSize: 39,
    marginTop: 17,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
  },
  heroIntro: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    marginTop: 5,
  },
  heroCopy: { flex: 1 },
  discover: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 60,
    marginTop: 17,
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 19,
  },
  discoverLabel: { flex: 1, fontSize: 20 },
  sectionHeading: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
    marginTop: 25,
  },
  statsCard: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 12,
  },
  statItem: { alignItems: "center", flex: 1, paddingVertical: 8 },
  statDivider: { height: 42, width: 1 },
  retryRow: { marginTop: 0, marginBottom: 18 },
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
  modalCard: { alignItems: "center", maxWidth: 420, width: "100%" },
  modalClose: {
    alignSelf: "flex-end",
    marginTop: -12,
    marginRight: -12,
    padding: 4,
  },
  modalTitle: { marginTop: 12, marginBottom: 8, textAlign: "center" },
  modalMessage: { marginTop: 16, textAlign: "center" },
  modalAction: { alignSelf: "stretch", marginTop: 18 },
});
