import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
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
import { useAuthUid } from "../../api/auth";
import { useTheme } from "../../theme/ThemeProvider";
import { useUnreadNotifications } from "../social/notificationHooks";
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
  const { user, profile } = useAuthContext();
  const uid = useAuthUid();
  const queryClient = useQueryClient();
  const summary = useHomeSummary();
  const { data: unread } = useUnreadNotifications();
  const unreadCount = unread?.unViewedCount ?? 0;
  const theme = useTheme();
  const [verificationDismissed, setVerificationDismissed] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationError, setVerificationError] = useState(false);

  const profileData = profile.status === "loaded" ? profile.profile : undefined;
  const firstName = profileData?.user_name?.split(/[\s_]/)[0] || "friend";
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
    navigation.navigate(screen);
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
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: theme.spacing.xl,
            paddingTop: theme.spacing.lg,
            paddingBottom: theme.spacing.xxxxl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View>
            <AppText
              variant="bodySmall"
              color="textSecondary"
              weight="semibold"
            >
              YOUR BEER PASSPORT
            </AppText>
            <AppText
              variant="display"
              color="title"
              accessibilityRole="header"
              style={styles.greeting}
            >
              Hello, {firstName}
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
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.borderMuted,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons
                name="notifications-outline"
                size={21}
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
                  <AppText variant="bodySmall" color="dangerText" weight="bold">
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
                styles.avatarButton,
                {
                  backgroundColor: theme.colors.highlight,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <AppText variant="bodySmall" color="highlightText" weight="bold">
                {firstName.slice(0, 1).toUpperCase()}
              </AppText>
            </Pressable>
          </View>
        </View>

        <Card
          color="surfaceInverse"
          elevation="raised"
          radius="xxl"
          padding="xxxl"
          style={styles.heroCard}
        >
          <View style={styles.heroEyebrow}>
            <Ionicons
              name="sparkles-outline"
              size={16}
              color={theme.colors.accentEarned}
            />
            <AppText variant="bodySmall" color="textInverse" weight="semibold">
              MADE FOR YOUR NEXT FAVORITE
            </AppText>
          </View>
          <AppText
            variant="title"
            color="textInverse"
            accessibilityRole="header"
            style={styles.heroTitle}
          >
            A good find is worth remembering.
          </AppText>
          <AppText variant="body" color="textInverse" style={styles.heroBody}>
            Explore something new, then keep it in your passport.
          </AppText>
          <Button
            label="Discover a beer"
            accessibilityLabel="Discover a beer"
            variant="primary"
            onPress={() => navigateTo("SearchBeers")}
            style={styles.heroButton}
          />
        </Card>

        <View style={styles.sectionHeading}>
          <View>
            <AppText variant="title" color="title" accessibilityRole="header">
              Your journey
            </AppText>
            <AppText variant="bodySmall" color="textSecondary">
              Every great passport starts somewhere.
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
            value={summary.isError ? "—" : String(triedCount)}
            label="tried"
          />
          <View
            style={[
              styles.statDivider,
              { backgroundColor: theme.colors.borderMuted },
            ]}
          />
          <Stat
            value={summary.isError ? "—" : String(likedCount)}
            label="favorites"
          />
          <View
            style={[
              styles.statDivider,
              { backgroundColor: theme.colors.borderMuted },
            ]}
          />
          <Stat
            value={summary.isError ? "—" : String(badgeCount)}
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

        <View style={styles.sectionHeading}>
          <AppText variant="title" color="title" accessibilityRole="header">
            Pick up where you left off
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Explore collections"
          onPress={() => navigateTo("AllCollections")}
          style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
        >
          <Card
            color="surface"
            elevation="card"
            radius="xl"
            padding="xxl"
            style={[
              styles.collectionCard,
              { borderColor: theme.colors.borderMuted },
            ]}
          >
            <View
              style={[
                styles.collectionIcon,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Ionicons
                name="map-outline"
                size={24}
                color={theme.colors.highlight}
              />
            </View>
            <View style={styles.collectionCopy}>
              <AppText
                variant="bodySmall"
                color="textSecondary"
                weight="semibold"
              >
                COLLECTIONS
              </AppText>
              <AppText variant="title" color="title" style={styles.cardTitle}>
                Follow a trail
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                Find a new style, build your passport, and earn a badge.
              </AppText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={21}
              color={theme.colors.textSecondary}
            />
          </Card>
        </Pressable>

        <View style={styles.linkGrid}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View tried beers"
            onPress={() => navigateTo("YourBeers")}
            style={({ pressed }) => [
              styles.linkPressable,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Card
              color="surfaceMuted"
              elevation="none"
              radius="lg"
              padding="xl"
              style={styles.linkCard}
            >
              <Ionicons
                name="book-outline"
                size={21}
                color={theme.colors.highlight}
              />
              <AppText
                variant="body"
                color="title"
                weight="semibold"
                style={styles.linkTitle}
              >
                My passport
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                {triedCount} {triedCount === 1 ? "beer" : "beers"} collected
              </AppText>
            </Card>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Find friends"
            onPress={() => navigateTo("Friends")}
            style={({ pressed }) => [
              styles.linkPressable,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Card
              color="surfaceMuted"
              elevation="none"
              radius="lg"
              padding="xl"
              style={styles.linkCard}
            >
              <Ionicons
                name="people-outline"
                size={21}
                color={theme.colors.highlight}
              />
              <AppText
                variant="body"
                color="title"
                weight="semibold"
                style={styles.linkTitle}
              >
                Find your people
              </AppText>
              <AppText variant="bodySmall" color="textSecondary">
                Share good discoveries
              </AppText>
            </Card>
          </Pressable>
        </View>

        <Button
          label="See your badges"
          accessibilityLabel="See your earned badges"
          variant="ghost"
          onPress={() => navigateTo("YourBadges")}
          style={styles.badgesButton}
        />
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
  content: { flexGrow: 1 },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  greeting: { marginTop: 4 },
  headerActions: { alignItems: "center", flexDirection: "row", gap: 10 },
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
    borderRadius: 24,
    borderWidth: 1,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  avatarButton: {
    alignItems: "center",
    borderRadius: 24,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  heroCard: { marginBottom: 30 },
  heroEyebrow: { alignItems: "center", flexDirection: "row", gap: 8 },
  heroTitle: { marginTop: 18, maxWidth: 300 },
  heroBody: { marginTop: 8, opacity: 0.86 },
  heroButton: { alignSelf: "flex-start", marginTop: 22 },
  sectionHeading: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
    marginTop: 8,
  },
  statsCard: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 28,
  },
  statItem: { alignItems: "center", flex: 1, paddingVertical: 8 },
  statDivider: { height: 42, width: 1 },
  retryRow: { marginTop: -17, marginBottom: 18 },
  collectionCard: {
    alignItems: "center",
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
  },
  collectionIcon: {
    alignItems: "center",
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  collectionCopy: { flex: 1 },
  cardTitle: { marginVertical: 3 },
  linkGrid: { flexDirection: "row", gap: 12, marginTop: 14 },
  linkPressable: { flex: 1 },
  linkCard: { minHeight: 126 },
  linkTitle: { marginTop: 12, marginBottom: 3 },
  badgesButton: { alignSelf: "flex-start", marginTop: 6 },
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
