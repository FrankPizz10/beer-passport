import React, { useState, useCallback } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthUid } from "../../api/auth";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchNotifications } from "../../api/legacyRequests";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { NotificationType, type Notification } from "../../types/models";
import type { NotificationsProps } from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";

import { markNotificationsViewed, notificationKeys } from "./notificationHooks";

type NotificationState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; notifications: Notification[] };

const NotificationsScreen = (props: NotificationsProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const uid = useAuthUid();
  const queryClient = useQueryClient();
  const [notificationState, setNotificationState] = useState<NotificationState>(
    { status: "loading" },
  );

  const loadNotifications = useCallback(async () => {
    setNotificationState({ status: "loading" });
    try {
      const data = await fetchNotifications();
      setNotificationState({ status: "loaded", notifications: data });
      const unreadIds = data
        .filter(({ viewed }) => viewed === false)
        .map(({ id }) => id);
      if (uid && unreadIds.length > 0) {
        void markNotificationsViewed(unreadIds)
          .then(() =>
            queryClient.invalidateQueries({
              queryKey: notificationKeys.unread(uid),
            }),
          )
          .catch(() => {
            // Keep the unread badge server-backed if marking viewed fails.
          });
      }
    } catch (error) {
      console.log(error);
      setNotificationState({ status: "error" });
    }
  }, [queryClient, uid]);

  useFocusEffect(
    useCallback(() => {
      void loadNotifications();
    }, [loadNotifications]),
  );

  const handleNotificationPress = async (notificationId: number) => {
    if (notificationState.status !== "loaded") return;
    const notification = notificationState.notifications.find(
      (notification) => notification.id === notificationId,
    );
    if (notification?.type === NotificationType.NEW_FRIEND) {
      navigation.navigate("Friends");
    } else if (notification?.type === NotificationType.BADGE_EARNED) {
      navigation.navigate("YourBadges");
    } else if (
      (notification as { type: string } | undefined)?.type ===
      "COLLECTION_COMPLETED"
    ) {
      navigation.navigate("AllCollections");
    }
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xxxl,
          paddingTop: theme.spacing.xl,
          paddingBottom: theme.spacing.xxxl,
        }}
        showsVerticalScrollIndicator={false}
      >
        <AppText
          variant="display"
          color="title"
          accessibilityRole="header"
          style={{ marginBottom: theme.spacing.xl }}
        >
          Activity
        </AppText>
        <Button
          label="Friends"
          accessibilityLabel="Open friends and friend requests"
          variant="ghost"
          onPress={() => navigation.navigate("Friends")}
          style={{ marginBottom: theme.spacing.xl }}
        />
        <AppText
          variant="title"
          color="title"
          style={{ marginBottom: theme.spacing.md }}
        >
          Notifications
        </AppText>
        {notificationState.status === "loading" ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xl"
            style={{ alignItems: "center", gap: theme.spacing.md }}
          >
            <ActivityIndicator color={theme.colors.highlight} />
            <AppText variant="body" color="textSecondary">
              Loading your notifications…
            </AppText>
          </Card>
        ) : notificationState.status === "error" ? (
          <Card
            color="surface"
            elevation="none"
            radius="lg"
            padding="xl"
            style={{ gap: theme.spacing.md }}
          >
            <AppText variant="title" color="title">
              Notifications aren’t available right now.
            </AppText>
            <AppText variant="body" color="textPrimary">
              Check your connection and try again.
            </AppText>
            <Button
              variant="highlight"
              label="Try again"
              accessibilityLabel="Retry loading your notifications"
              onPress={() => void loadNotifications()}
            />
          </Card>
        ) : notificationState.notifications.length === 0 ? (
          <>
            <Card
              color="surface"
              elevation="none"
              radius="lg"
              padding="xl"
              accessibilityLabel="You’re all caught up"
              style={{
                borderColor: theme.colors.borderMuted,
                borderWidth: theme.borderWidths.thin,
              }}
            >
              <AppText
                variant="title"
                color="title"
                style={{ marginBottom: theme.spacing.lg }}
              >
                You’re all caught up.
              </AppText>
              <AppText variant="body" color="textPrimary">
                Existing notifications will appear here when you have them.
              </AppText>
            </Card>

            <Button
              variant="ghost"
              label="Find a beer"
              accessibilityLabel="Find a beer in Discover"
              onPress={() =>
                navigation.navigate("DiscoverTab", {
                  screen: "SearchBeers",
                  pop: true,
                })
              }
              style={{
                borderColor: theme.colors.borderMuted,
                borderRadius: theme.radii.md,
                borderWidth: theme.borderWidths.thin,
                minHeight: theme.sizing.minTouchTarget,
                alignSelf: "stretch",
                marginTop: theme.spacing.xl,
                marginBottom: theme.spacing.xxxl,
              }}
            />
          </>
        ) : (
          <View style={{ gap: theme.spacing.md }}>
            {notificationState.notifications.map((notification) => (
              <Pressable
                key={notification.id}
                accessibilityRole="button"
                accessibilityLabel={`${notification.message}${notification.viewed ? "" : ", unread"}`}
                onPress={() => handleNotificationPress(notification.id)}
              >
                <Card
                  color="surface"
                  elevation="none"
                  radius="md"
                  padding="lg"
                  style={{
                    borderColor: notification.viewed
                      ? theme.colors.borderMuted
                      : theme.colors.title,
                    borderWidth: theme.borderWidths.thin,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: theme.spacing.md,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: theme.radii.xxl,
                      backgroundColor: notification.viewed
                        ? "transparent"
                        : theme.colors.title,
                      borderWidth: notification.viewed
                        ? 0
                        : theme.borderWidths.thin,
                      borderColor: theme.colors.title,
                    }}
                  />
                  <AppText
                    variant="body"
                    color="textPrimary"
                    style={{ flex: 1 }}
                  >
                    {notification.message}
                  </AppText>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default NotificationsScreen;
