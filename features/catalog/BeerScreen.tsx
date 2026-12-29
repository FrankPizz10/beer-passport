import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { BeerArtwork } from "../../components/BeerArtwork";
import { HomeArtwork } from "../home/HomeArtwork";
import { DiscoverArtwork } from "../search/DiscoverArtwork";
import { BeerDetailArtwork } from "./BeerDetailArtwork";
import { analytics } from "../../analytics";
import { isApiErrorKind } from "../../api/errors";
import type {
  BeerProps,
  AuthenticatedStackParamList,
} from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";
import {
  useBeer,
  useRemoveUserBeer,
  useSetUserBeer,
  useUserBeer,
  useUserBeerWritePending,
} from "../beers/hooks";
import { PassportSaved } from "./PassportSaved";
import {
  useSavedCollectionProgress,
  type SavedCollectionProgress,
} from "./useSavedCollectionProgress";

type BeerAction = "try" | "remove" | "like" | "unlike";

const returnLabels: Partial<Record<keyof AuthenticatedStackParamList, string>> =
  {
    Collection: "Back to collection",
    AllCollections: "Back to collections",
    Brewery: "Back to brewery",
    Category: "Back to category",
    YourBeers: "Back to Passport",
    SearchBeers: "Back to Discover",
    Home: "Back to Home",
    FriendProfile: "Back to profile",
  };

const mutationFailures: Record<BeerAction, string> = {
  try: "Couldn’t mark this beer as tried. Try again.",
  remove: "Couldn’t remove this beer from Tried. Try again.",
  like: "Couldn’t like this beer. Try again.",
  unlike: "Couldn’t unlike this beer. Try again.",
};

function BeerScreen(props: BeerProps) {
  return <BeerDetail key={props.route.params.beer_id} {...props} />;
}

function BeerDetail({ navigation, route }: BeerProps) {
  const beerId = route.params.beer_id;
  const theme = useTheme();
  const beerQuery = useBeer(beerId);
  const userBeerQuery = useUserBeer(beerId);
  const { data: beer } = beerQuery;
  const { data: userBeer } = userBeerQuery;
  const setUserBeer = useSetUserBeer(beerId);
  const removeUserBeer = useRemoveUserBeer(beerId);
  const writePending = useUserBeerWritePending(beerId);
  const submitting = useRef(false);
  const leavingConfirmation = useRef(false);
  const focusVersion = useRef(0);
  useEffect(
    () =>
      navigation.addListener("blur", () => {
        focusVersion.current++;
      }),
    [navigation],
  );
  const [pendingStatus, setPendingStatus] = useState<{
    tried: boolean;
    liked: boolean;
  }>();
  const [failedAction, setFailedAction] = useState<BeerAction>();
  const collection = useSavedCollectionProgress(beerId, !!beer);
  const [saved, setSaved] = useState<{
    beerName: string;
    progress: SavedCollectionProgress;
  }>();

  const statusKnown =
    userBeerQuery.isSuccess &&
    userBeer !== undefined &&
    !userBeerQuery.isPaused;
  const showStatus = statusKnown && !writePending;
  const tried = pendingStatus?.tried ?? (showStatus && userBeer !== null);
  const liked =
    pendingStatus?.liked ?? (showStatus && userBeer?.liked === true);
  const mutationsDisabled =
    !statusKnown || userBeerQuery.isFetching || writePending || !!pendingStatus;

  const { routes } = navigation.getState();
  const previous = routes[routes.findIndex(({ key }) => key === route.key) - 1];
  const returnLabel = previous
    ? returnLabels[previous.name] || "Go back"
    : "Back to Home";

  const leave = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate("HomeTab");
  };

  const leaveConfirmation = (action: () => void) => {
    if (leavingConfirmation.current || !navigation.isFocused()) return;
    leavingConfirmation.current = true;
    action();
  };

  const viewPassport = () => {
    if (previous?.name === "YourBeers") {
      leave();
    } else {
      navigation.navigate("PassportTab", { screen: "YourBeers", pop: true });
    }
  };

  const customShare = async () => {
    const universalBeerUrl = `https://web.beer-passport.com/beers?id=${beer?.id}`;
    try {
      await Share.share({
        title: "Check out this beer on Beerpassport!",
        message: `I found this amazing beer on Beerpassport: ${beer?.name}. 🍻\n\nDiscover more about it here: ${universalBeerUrl}\n\nCheers!`,
      });
      analytics.log("share_opened", { target: "beer" });
    } catch (err) {
      console.log("Error => ", err);
    }
  };

  const submit = async (action: BeerAction) => {
    if (
      mutationsDisabled ||
      submitting.current ||
      saved ||
      !navigation.isFocused() ||
      (action === "try" && tried) ||
      (action === "remove" && !tried)
    )
      return;

    submitting.current = true;
    const submittedFrom = focusVersion.current;
    // The hooks may update the cache optimistically. Keep the current labels
    // until this request settles.
    setPendingStatus({ tried, liked });
    setFailedAction(undefined);
    const refreshProgress = action === "try" && collection.shouldRefresh;
    try {
      if (action === "remove") {
        await removeUserBeer.mutateAsync(beerId);
      } else {
        await setUserBeer.mutateAsync({
          beerId,
          liked: action === "like",
          ...(refreshProgress && { refreshOwnBadges: true }),
        });
        const progressRefresh = refreshProgress
          ? collection.refresh(route.params.collection_id)
          : undefined;
        if (
          action === "try" &&
          beer &&
          navigation.isFocused() &&
          submittedFrom === focusVersion.current
        ) {
          setSaved({
            beerName: beer.name,
            progress: { state: refreshProgress ? "loading" : "none" },
          });
          void progressRefresh?.then((progress) => {
            setSaved({ beerName: beer.name, progress });
          });
        }
      }
    } catch {
      setFailedAction(action);
    } finally {
      submitting.current = false;
      setPendingStatus(undefined);
    }
  };

  if (saved) {
    return (
      <PassportSaved
        {...saved}
        returnLabel={
          returnLabel === "Back to Discover"
            ? "Continue exploring"
            : returnLabel
        }
        onReturn={() => leaveConfirmation(leave)}
        onViewPassport={() => leaveConfirmation(viewPassport)}
      />
    );
  }

  const loading = !beer && beerQuery.isPending && !beerQuery.isPaused;
  const recovery = !beer && !loading;
  const connectionProblem =
    beerQuery.isPaused ||
    isApiErrorKind(beerQuery.error, "network") ||
    isApiErrorKind(beerQuery.error, "timeout");

  // A missing badge row can mean zero progress. Keep the catalog membership
  // visible and show progress only when the server supplied a matching badge.
  const badgesByCollection = new Map(
    (collection.progress ?? []).map((badge) => [badge.collection.id, badge]),
  );
  const membersById = new Map(
    collection.memberCollections.map(({ id, name }) => [id, { id, name }]),
  );
  for (const badge of badgesByCollection.values()) {
    if (!membersById.has(badge.collection.id)) {
      membersById.set(badge.collection.id, badge.collection);
    }
  }
  const orderedCollections = [...membersById.values()].sort(
    (a, b) =>
      Number(b.id === route.params.collection_id) -
        Number(a.id === route.params.collection_id) || a.id - b.id,
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <View
        style={[styles.navigation, { borderBottomColor: theme.colors.divider }]}
      >
        <Pressable
          onPress={leave}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel={returnLabel}
        >
          <BeerDetailArtwork name="back" size={30} />
        </Pressable>
        <HomeArtwork name="compass" size={34} />
        <AppText
          variant="title"
          color="title"
          style={[styles.wordmark, { fontFamily: theme.fontFamilies.display }]}
        >
          Beer Passport
        </AppText>
        {beer && (
          <Pressable
            onPress={() => void customShare()}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Share beer"
          >
            <BeerDetailArtwork name="share" size={30} />
          </Pressable>
        )}
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          (loading || recovery) && styles.centeredContent,
        ]}
      >
        {loading && (
          <View style={styles.statusContainer} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={theme.colors.title} />
            <AppText align="center">Loading beer…</AppText>
          </View>
        )}
        {recovery && (
          <View style={styles.recovery}>
            <MaterialCommunityIcons
              name={connectionProblem ? "wifi-off" : "alert-circle-outline"}
              size={52}
              color={theme.colors.title}
              accessible={false}
            />
            <AppText
              variant="display"
              color="title"
              align="center"
              style={{ fontFamily: theme.fontFamilies.display }}
              accessibilityRole="header"
            >
              We couldn’t load this beer
            </AppText>
            <AppText align="center" color="textSecondary">
              {connectionProblem
                ? "Check your connection, then try again."
                : "The beer details are unavailable right now. Please try again."}
            </AppText>
            <View style={styles.recoveryActions}>
              <Button
                variant="highlight"
                label="Retry"
                loading={beerQuery.isFetching}
                onPress={() => void beerQuery.refetch({ cancelRefetch: false })}
                accessibilityLabel="Retry loading beer"
                loadingAccessibilityLabel="Retrying beer details"
              />
              <Button
                variant="ghost"
                label={returnLabel}
                accessibilityLabel={returnLabel}
                onPress={leave}
              />
            </View>
          </View>
        )}
        {!recovery && beer && (
          <>
            <Card
              color="surface"
              elevation="none"
              radius="xl"
              padding="lg"
              style={[styles.hero, { borderColor: theme.colors.borderMuted }]}
            >
              <BeerArtwork size={104} />
              <View style={styles.heroCopy}>
                {beer.style?.style_name && (
                  <View
                    style={[
                      styles.chip,
                      { borderColor: theme.colors.borderMuted },
                    ]}
                  >
                    <AppText variant="bodySmall" color="textSecondary">
                      {beer.style.style_name}
                    </AppText>
                  </View>
                )}
                <AppText
                  variant="display"
                  color="title"
                  accessibilityRole="header"
                  style={{ fontFamily: theme.fontFamilies.display }}
                >
                  {beer.name}
                </AppText>
                {beer.brewery?.name && (
                  <AppText color="textSecondary">{beer.brewery.name}</AppText>
                )}
              </View>
            </Card>
            <View style={styles.info}>
              {beer.style?.style_name && (
                <DetailRow
                  label="Style"
                  value={beer.style.style_name}
                  icon="style"
                />
              )}
              {beer.brewery?.name && (
                <DetailRow
                  label="Brewery"
                  value={beer.brewery.name}
                  icon="brewery"
                  onPress={() =>
                    navigation.navigate("Brewery", {
                      brewery_id: beer.brewery!.id,
                    })
                  }
                />
              )}
              {beer.category?.cat_name && (
                <DetailRow
                  label="Category"
                  value={beer.category.cat_name}
                  icon="category"
                  onPress={() =>
                    navigation.navigate("Category", {
                      cat_id: beer.category!.id,
                    })
                  }
                />
              )}
              {beer.abv != null && (
                <DetailRow label="ABV" value={`${beer.abv}% ABV`} icon="abv" />
              )}
            </View>
            {beer.descript && (
              <View style={styles.section}>
                <AppText
                  variant="title"
                  color="title"
                  accessibilityRole="header"
                >
                  Description
                </AppText>
                <BeerDescription
                  key={beer.descript}
                  description={beer.descript}
                />
              </View>
            )}
            {orderedCollections.length > 0 && (
              <View style={styles.section}>
                <AppText
                  variant="title"
                  color="title"
                  accessibilityRole="header"
                >
                  Collections
                </AppText>
                {orderedCollections.map((member) => {
                  const badge = badgesByCollection.get(member.id);
                  return (
                    <Pressable
                      key={member.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View collection ${member.name}`}
                      onPress={() =>
                        navigation.navigate("Collection", {
                          collection_id: member.id,
                        })
                      }
                      style={[
                        styles.progressCard,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.borderMuted,
                        },
                      ]}
                    >
                      <AppText weight="semibold" color="title">
                        {member.name}
                      </AppText>
                      {badge && (
                        <>
                          <View
                            style={[
                              styles.track,
                              { backgroundColor: theme.colors.surfaceMuted },
                            ]}
                          >
                            <View
                              style={[
                                styles.fill,
                                {
                                  backgroundColor:
                                    theme.colors.accentEarnedLine,
                                  width: `${Math.min(1, Math.max(0, badge.progress)) * 100}%`,
                                },
                              ]}
                            />
                          </View>
                          <AppText variant="bodySmall" color="textSecondary">
                            {badge.earned
                              ? "Completed"
                              : `${Math.min(99, Math.round(Math.max(0, badge.progress) * 100))}% complete`}
                          </AppText>
                        </>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
            {collection.progressUnavailable && (
              <View
                style={styles.statusContainer}
                accessibilityLiveRegion="polite"
              >
                <AppText color="textSecondary">
                  Collection progress is temporarily unavailable.
                </AppText>
                <Button
                  variant="ghost"
                  label="Retry progress"
                  accessibilityLabel="Retry collection progress"
                  onPress={collection.retryProgress}
                />
              </View>
            )}
            {!statusKnown && (
              <View
                style={styles.statusContainer}
                accessibilityLiveRegion="polite"
              >
                <AppText color="textSecondary" align="center">
                  {userBeerQuery.isError || userBeerQuery.isPaused
                    ? "Your tried and liked status could not be loaded."
                    : "Loading your tried and liked status…"}
                </AppText>
                {(userBeerQuery.isError || userBeerQuery.isPaused) && (
                  <Button
                    variant="ghost"
                    label="Retry status"
                    loading={userBeerQuery.isFetching}
                    onPress={() =>
                      void userBeerQuery.refetch({ cancelRefetch: false })
                    }
                    accessibilityLabel="Retry loading tried and liked status"
                  />
                )}
              </View>
            )}
            {failedAction && (
              <View accessibilityRole="alert" style={styles.statusContainer}>
                <AppText color="danger">
                  {mutationFailures[failedAction]}
                </AppText>
                <Button
                  variant="ghost"
                  label="Retry action"
                  accessibilityLabel="Retry beer action"
                  disabled={mutationsDisabled}
                  onPress={() => void submit(failedAction)}
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
      {!recovery && beer && (
        <View
          style={[
            styles.actions,
            {
              backgroundColor: theme.colors.surface,
              borderTopColor: theme.colors.divider,
            },
          ]}
        >
          <Button
            variant="highlight"
            style={
              tried
                ? { borderWidth: 1, borderColor: theme.colors.accentEarnedLine }
                : undefined
            }
            label={tried ? "Tried" : "Mark as tried"}
            onPress={() => void submit(tried ? "remove" : "try")}
            disabled={mutationsDisabled}
            loading={writePending || !!pendingStatus}
            loadingAccessibilityLabel="Updating your Passport"
            accessibilityLabel={
              tried ? "Remove beer from tried list" : "Mark beer as tried"
            }
          />
          {tried && (
            <View pointerEvents="none" style={styles.triedIcon}>
              <BeerDetailArtwork name="tried" size={28} />
            </View>
          )}
          <Pressable
            style={[styles.likeAction, { borderColor: theme.colors.border }]}
            onPress={() => void submit(liked ? "unlike" : "like")}
            disabled={mutationsDisabled}
            accessibilityRole="button"
            accessibilityState={{
              disabled: mutationsDisabled,
              selected: liked,
            }}
            accessibilityLabel={liked ? "Unlike beer" : "Like beer"}
          >
            <HomeArtwork name="likes" size={28} />
            <AppText weight="semibold">{liked ? "Unlike" : "Like"}</AppText>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function BeerDescription({ description }: { description: string }) {
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={styles.description}>
      <View
        style={styles.descriptionMeasurement}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <AppText
          variant="bodySmall"
          onTextLayout={({ nativeEvent }) => {
            const exceedsLimit = nativeEvent.lines.length > 4;
            setOverflows(exceedsLimit);
            if (!exceedsLimit) setExpanded(false);
          }}
        >
          {description}
        </AppText>
      </View>
      <AppText variant="bodySmall" numberOfLines={expanded ? undefined : 4}>
        {description}
      </AppText>
      {overflows && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((previous) => !previous)}
          style={styles.descriptionToggle}
        >
          <AppText variant="bodySmall" weight="semibold" color="title">
            {expanded ? "Show less" : "Read more"}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function DetailRow({
  label,
  value,
  icon,
  onPress,
}: {
  label: string;
  value: string;
  icon: "style" | "brewery" | "category" | "abv";
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const content = (
    <>
      {icon === "brewery" ? (
        <DiscoverArtwork name="brewery" size={32} />
      ) : icon === "abv" ? (
        <Ionicons
          name="water-outline"
          size={24}
          color={colors.title}
          accessible={false}
        />
      ) : (
        <BeerDetailArtwork name={icon} size={32} />
      )}
      <View style={styles.rowCopy}>
        <AppText variant="bodySmall" color="textSecondary">
          {label}
        </AppText>
        <AppText color="title" weight="semibold">
          {value}
        </AppText>
      </View>
      {onPress && (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={colors.textSecondary}
          accessible={false}
        />
      )}
    </>
  );
  const style = [styles.detailRow, { borderBottomColor: colors.divider }];
  return onPress ? (
    <Pressable
      style={style}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View ${label}: ${value}`}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

export default BeerScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  navigation: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  wordmark: { flex: 1 },
  content: { padding: 20, gap: 20 },
  centeredContent: { flexGrow: 1, justifyContent: "center" },
  hero: { flexDirection: "row", alignItems: "center", gap: 16, borderWidth: 1 },
  heroCopy: { flex: 1, gap: 5 },
  chip: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  info: { gap: 0 },
  detailRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
  },
  rowCopy: { flex: 1 },
  section: { gap: 8 },
  description: { marginTop: 4 },
  descriptionMeasurement: {
    position: "absolute",
    left: 0,
    right: 0,
    opacity: 0,
  },
  descriptionToggle: {
    alignSelf: "flex-start",
    minHeight: 48,
    justifyContent: "center",
  },
  statusContainer: { alignItems: "center", gap: 8 },
  progressCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  actions: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  likeAction: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  triedIcon: { position: "absolute", left: 36, top: 24 },
  recovery: { alignItems: "center", paddingHorizontal: 20, gap: 12 },
  recoveryActions: { alignSelf: "stretch", gap: 12, marginTop: 24 },
});
