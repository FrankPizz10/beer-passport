import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthUid } from "../../api/auth";
import { isApiErrorKind } from "../../api/errors";
import type { NotificationsProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useConnectivity } from "../../monitoring/connectivity";
import { isOffline } from "../../monitoring/connectivityState";
import { useTheme } from "../../theme/ThemeProvider";
import { HomeArtwork } from "../home/HomeArtwork";
import { socialKeys } from "./keys";
import { markNotificationsViewed, notificationKeys } from "./notificationHooks";
import { initials } from "./relationship";
import { UpdatesArtwork } from "./UpdatesArtwork";
import {
  getIncomingRequests,
  getUpdates,
  notificationArtwork,
  relativeUpdateTime,
  respondToRequest,
  type FollowRequest,
} from "./updatesApi";

export default function NotificationsScreen(props: NotificationsProps) {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const stacked = fontScale >= 1.4 || width < 360;
  const uid = useAuthUid();
  const focused = useIsFocused();
  const offline = isOffline(useConnectivity());
  const client = useQueryClient();
  const listKey = notificationKeys.list(uid ?? "signed-out");
  const requestsKey = socialKeys.incomingRequests(uid ?? "signed-out");
  const updates = useQuery({
    queryKey: listKey,
    queryFn: ({ signal }) => getUpdates(signal),
    enabled: uid !== null && focused,
    retry: false,
  });
  const requests = useQuery({
    queryKey: requestsKey,
    queryFn: ({ signal }) => getIncomingRequests(signal),
    enabled: uid !== null && focused,
    retry: false,
  });
  const marked = useRef<string | null>(null);
  useEffect(() => {
    if (!focused || !uid || !updates.data) return;
    const stamp = `${uid}:${updates.dataUpdatedAt}`;
    if (marked.current === stamp) return;
    marked.current = stamp;
    const ids = updates.data
      .filter((item) => !item.viewed)
      .map((item) => item.id);
    if (!ids.length) return;
    void markNotificationsViewed(ids)
      .then(() =>
        client.invalidateQueries({ queryKey: notificationKeys.unread(uid) }),
      )
      .catch(() => {
        // The unread count remains server-backed if marking fails.
      });
  }, [client, focused, uid, updates.data, updates.dataUpdatedAt]);

  const busy = useRef(new Set<number>());
  const [pending, setPending] = useState<Record<number, "approve" | "decline">>(
    {},
  );
  const [requestNotice, setRequestNotice] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  async function respond(id: number, action: "approve" | "decline") {
    if (!uid || offline || busy.current.has(id)) return;
    busy.current.add(id);
    setPending((previous) => ({ ...previous, [id]: action }));
    setRequestNotice(null);
    setErrors((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    try {
      await respondToRequest(id, action);
      client.setQueryData<FollowRequest[]>(requestsKey, (previous) =>
        previous?.filter((row) => row.requester_id !== id),
      );
      void client.invalidateQueries({ queryKey: requestsKey });
    } catch (error) {
      setErrors((previous) => ({
        ...previous,
        [id]: isApiErrorKind(error, "notFound")
          ? "This request is no longer available."
          : "Couldn’t update this request. Please try again.",
      }));
      if (isApiErrorKind(error, "notFound")) {
        setRequestNotice("This request is no longer available.");
      }
      // A server error can occur after a request has been consumed.
      void client.invalidateQueries({ queryKey: requestsKey });
    } finally {
      busy.current.delete(id);
      setPending((previous) => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    }
  }

  const openNotification = (type: string) => {
    if (type === "NEW_FRIEND") navigation.navigate("Friends");
    else if (type === "BADGE_EARNED") navigation.navigate("YourBadges");
    else if (type === "COLLECTION_COMPLETED")
      navigation.navigate("AllCollections");
  };
  const isNavigable = (type: string) =>
    ["NEW_FRIEND", "BADGE_EARNED", "COLLECTION_COMPLETED"].includes(type);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.lg,
          paddingBottom: theme.spacing.xxxl,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: 680, gap: theme.spacing.xl }}>
          <View
            style={{
              flexDirection: stacked ? "column" : "row",
              alignItems: stacked ? "flex-start" : "center",
              justifyContent: "space-between",
              gap: theme.spacing.md,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexShrink: 1,
                gap: theme.spacing.sm,
              }}
            >
              <UpdatesArtwork name="plane" size={44} />
              <AppText
                variant="display"
                color="title"
                accessibilityRole="header"
                style={{
                  fontFamily: theme.fontFamilies.display,
                  fontWeight: "normal",
                  flexShrink: 1,
                }}
              >
                Updates
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open friends"
              onPress={() => navigation.navigate("Friends")}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
                minHeight: theme.sizing.minTouchTarget,
                paddingHorizontal: theme.spacing.md,
                borderWidth: theme.borderWidths.thin,
                borderColor: theme.colors.borderMuted,
                borderRadius: theme.radii.lg,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <UpdatesArtwork name="friends" size={30} />
              <AppText variant="button" color="title">
                Friends
              </AppText>
            </Pressable>
          </View>

          {offline && (
            <AppText
              color="textSecondary"
              accessibilityLabel="You’re offline. Reconnect to refresh updates."
            >
              You’re offline. Reconnect to refresh updates.
            </AppText>
          )}

          {requestNotice && (
            <AppText color="textSecondary">{requestNotice}</AppText>
          )}
          {requests.data && requests.data.length > 0 && (
            <View style={{ gap: theme.spacing.md }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.sm,
                }}
              >
                <SectionTitle>Follow requests</SectionTitle>
                <View
                  style={{
                    backgroundColor: theme.colors.accentEarned,
                    borderRadius: theme.radii.lg,
                    paddingHorizontal: theme.spacing.sm,
                  }}
                >
                  <AppText
                    variant="bodySmall"
                    color="accentEarnedText"
                    weight="bold"
                  >
                    {requests.data.length}
                  </AppText>
                </View>
              </View>
              {requests.data.map(({ requester_id, requester }) => (
                <View
                  key={requester_id}
                  style={{
                    backgroundColor: theme.colors.surface,
                    borderRadius: theme.radii.lg,
                    padding: theme.spacing.lg,
                    gap: theme.spacing.md,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: theme.spacing.md,
                    }}
                  >
                    <View
                      accessible={false}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: theme.radii.xxl,
                        backgroundColor: theme.colors.highlight,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <AppText color="highlightText" weight="bold">
                        {initials(requester.user_name)}
                      </AppText>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText weight="semibold">{requester.user_name}</AppText>
                      <AppText variant="bodySmall" color="textSecondary">
                        wants to follow you
                      </AppText>
                    </View>
                  </View>
                  <View
                    style={{
                      flexDirection: stacked ? "column" : "row",
                      gap: theme.spacing.sm,
                    }}
                  >
                    <Button
                      label="Accept"
                      accessibilityLabel={`Accept ${requester.user_name}’s request`}
                      variant="earned"
                      loading={pending[requester_id] === "approve"}
                      disabled={offline || !!pending[requester_id]}
                      onPress={() => void respond(requester_id, "approve")}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Decline"
                      accessibilityLabel={`Decline ${requester.user_name}’s request`}
                      variant="ghost"
                      loading={pending[requester_id] === "decline"}
                      disabled={offline || !!pending[requester_id]}
                      onPress={() => void respond(requester_id, "decline")}
                      style={{
                        flex: 1,
                        borderWidth: theme.borderWidths.thin,
                        borderColor: theme.colors.borderMuted,
                      }}
                    />
                  </View>
                  {errors[requester_id] && (
                    <AppText color="danger" accessibilityRole="text">
                      {errors[requester_id]}
                    </AppText>
                  )}
                </View>
              ))}
            </View>
          )}
          {requests.isPending && !offline && (
            <Loading label="Loading follow requests…" />
          )}
          {requests.isError && !offline && (
            <State
              title="Follow requests aren’t available right now."
              onRetry={() => void requests.refetch()}
            />
          )}

          <View style={{ gap: theme.spacing.md }}>
            <SectionTitle>Recent</SectionTitle>
            {updates.isPending ? (
              !offline && <Loading label="Loading updates…" />
            ) : updates.isError && !updates.data ? (
              !offline && (
                <State
                  title="Updates aren’t available right now."
                  onRetry={() => void updates.refetch()}
                />
              )
            ) : updates.data?.length === 0 ? (
              <>
                <State
                  title="You’re all caught up."
                  detail="Your updates will appear here."
                />
                <Button
                  label="Find a beer"
                  accessibilityLabel="Find a beer in Discover"
                  variant="ghost"
                  onPress={() =>
                    navigation.navigate("DiscoverTab", {
                      screen: "SearchBeers",
                      pop: true,
                    })
                  }
                />
              </>
            ) : (
              <>
                {updates.isError && (
                  <State
                    title="Updates couldn’t be refreshed."
                    onRetry={() => void updates.refetch()}
                  />
                )}
                {updates.data?.map((item) => {
                  const time = relativeUpdateTime(
                    item.updated_at ?? item.created_at,
                  );
                  const content = (
                    <>
                      <HomeArtwork
                        name={notificationArtwork(item.type)}
                        size={38}
                      />
                      <View style={{ flex: 1, gap: theme.spacing.xs }}>
                        <AppText color="textPrimary">{item.message}</AppText>
                        {time && (
                          <AppText variant="bodySmall" color="textSecondary">
                            {time}
                          </AppText>
                        )}
                      </View>
                      {!item.viewed && (
                        <View
                          accessibilityElementsHidden
                          importantForAccessibility="no"
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: theme.radii.xxl,
                            backgroundColor: theme.colors.accentEarnedLine,
                          }}
                        />
                      )}
                    </>
                  );
                  const rowStyle = {
                    flexDirection: "row" as const,
                    alignItems: "center" as const,
                    gap: theme.spacing.md,
                    padding: theme.spacing.lg,
                    borderRadius: theme.radii.lg,
                    backgroundColor: item.viewed
                      ? theme.colors.background
                      : theme.colors.surface,
                    borderWidth: item.viewed ? 0 : theme.borderWidths.thin,
                    borderColor: item.viewed
                      ? theme.colors.divider
                      : theme.colors.borderMuted,
                  };
                  const label = `${item.message}${item.viewed ? "" : ", unread"}${time ? `, ${time}` : ""}`;
                  return isNavigable(item.type) ? (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      onPress={() => openNotification(item.type)}
                      style={({ pressed }) => [
                        rowStyle,
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      {content}
                    </Pressable>
                  ) : (
                    <View
                      key={item.id}
                      accessible
                      accessibilityLabel={label}
                      style={rowStyle}
                    >
                      {content}
                    </View>
                  );
                })}
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <AppText
      variant="title"
      color="title"
      accessibilityRole="header"
      style={{
        fontFamily: theme.fontFamilies.display,
        fontWeight: "normal",
        flexShrink: 1,
      }}
    >
      {children}
    </AppText>
  );
}

function Loading({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        alignItems: "center",
        padding: theme.spacing.lg,
        gap: theme.spacing.sm,
      }}
    >
      <ActivityIndicator color={theme.colors.accentEarnedLine} />
      <AppText color="textSecondary">{label}</AppText>
    </View>
  );
}

function State({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail?: string;
  onRetry?: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.lg,
        padding: theme.spacing.lg,
        gap: theme.spacing.sm,
      }}
    >
      <AppText weight="semibold" color="title">
        {title}
      </AppText>
      {detail && <AppText color="textSecondary">{detail}</AppText>}
      {onRetry && (
        <Button
          label="Try again"
          accessibilityLabel={`Retry: ${title}`}
          variant="ghost"
          onPress={onRetry}
        />
      )}
    </View>
  );
}
