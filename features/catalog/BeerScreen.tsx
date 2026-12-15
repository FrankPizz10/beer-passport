import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { analytics } from "../../analytics";
import {
  fetchCollection,
  fetchCollectionBeersByBeerId,
} from "../../api/legacyRequests";
import { isApiErrorKind } from "../../api/errors";
import type { BeerProps, RootStackParamList } from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";
import {
  useBeer,
  useRemoveUserBeer,
  useSetUserBeer,
  useUserBeer,
  useUserBeerWritePending,
} from "../beers/hooks";

const lighthouseCoast = require("../../assets/beer-detail/lighthouse-coast-day.png");
const standardPint = require("../../assets/beer-detail/standard-pint.png");

type BeerAction = "try" | "remove" | "like" | "unlike";

const returnLabels: Partial<Record<keyof RootStackParamList, string>> = {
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
  const [pendingStatus, setPendingStatus] = useState<{
    tried: boolean;
    liked: boolean;
  }>();
  const [failedAction, setFailedAction] = useState<BeerAction>();
  const [collectionId, setCollectionId] = useState<number>();
  const [collectionNames, setCollectionNames] = useState<string[]>([]);
  const [confirmedTried, setConfirmedTried] = useState(false);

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
  const canGoBack = navigation.canGoBack();
  const previousTab =
    previous?.name === "BottomTabNavigator"
      ? getFocusedRouteNameFromRoute(previous)
      : undefined;
  const returnLabel =
    previousTab === "SearchBeers"
      ? "Back to Discover"
      : previousTab === "YourBeers"
        ? "Back to Passport"
        : previousTab === "Home" || !canGoBack
          ? "Back to Home"
          : (previous && returnLabels[previous.name]) || "Go back";

  const leave = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace("BottomTabNavigator");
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
    if (mutationsDisabled || submitting.current) return;

    submitting.current = true;
    // The hooks may update the cache optimistically. Keep the current labels
    // until this request settles.
    setPendingStatus({ tried, liked });
    setFailedAction(undefined);
    try {
      if (action === "remove") {
        await removeUserBeer.mutateAsync(beerId);
        setConfirmedTried(false);
      } else {
        await setUserBeer.mutateAsync({
          beerId,
          liked: action === "like",
          collectionId,
        });
        if (action === "try") setConfirmedTried(true);
      }
    } catch {
      setFailedAction(action);
    } finally {
      submitting.current = false;
      setPendingStatus(undefined);
    }
  };

  const hasBeer = !!beer;
  useEffect(() => {
    if (!hasBeer) return;
    let active = true;
    const loadCollections = async () => {
      const memberships = await fetchCollectionBeersByBeerId(beerId).catch(
        () => [],
      );
      if (!active || !Array.isArray(memberships)) return;
      for (const membership of memberships) {
        void fetchCollection(membership.collection_id)
          .catch(() => undefined)
          .then((collection) => {
            if (!active || !collection) return;
            setCollectionId(collection.id);
            setCollectionNames((previous) =>
              previous.includes(collection.name)
                ? previous
                : [...previous, collection.name],
            );
          });
      }
    };
    void loadCollections();
    return () => {
      active = false;
    };
  }, [beerId, hasBeer]);

  const loading = !beer && beerQuery.isPending && !beerQuery.isPaused;
  const recovery = beerQuery.isError || (!beer && !loading);
  const connectionProblem =
    beerQuery.isPaused ||
    isApiErrorKind(beerQuery.error, "network") ||
    isApiErrorKind(beerQuery.error, "timeout");

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <View style={styles.navigation}>
        <TouchableOpacity
          onPress={leave}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={returnLabel}
        >
          <Ionicons name="chevron-back" size={20} color={theme.colors.title} />
          <AppText variant="bodySmall" weight="semibold" color="title">
            {recovery || !canGoBack ? returnLabel : "Back"}
          </AppText>
        </TouchableOpacity>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          (loading || recovery) && styles.centeredContent,
          recovery && styles.recoveryContent,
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
            <CoastArtwork />
            <AppText
              variant="display"
              color="title"
              align="center"
              style={styles.recoveryTitle}
              accessibilityRole="header"
            >
              We couldn’t load this beer
            </AppText>
            <AppText
              align="center"
              color="textSecondary"
              style={styles.recoveryMessage}
            >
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
                style={styles.primaryAction}
              />
              <Button
                variant="ghost"
                label={returnLabel}
                accessibilityLabel={returnLabel}
                onPress={leave}
                style={[
                  styles.outlineAction,
                  { borderColor: theme.colors.border },
                ]}
              />
            </View>
          </View>
        )}
        {!recovery && beer && (
          <View>
            <CoastArtwork showPint />

            <View style={styles.details}>
              <AppText
                variant="display"
                color="title"
                style={styles.title}
                accessibilityRole="header"
              >
                {beer.name}
              </AppText>

              {beer.brewery?.name ? (
                <DetailRow icon="business" label={beer.brewery.name} />
              ) : null}
              {beer.style?.style_name ? (
                <DetailRow icon="beer" label={beer.style.style_name} />
              ) : null}
              {beer.abv != null ? (
                <DetailRow icon="water" label={`${beer.abv}% ABV`} />
              ) : null}
              {beer.descript && (
                <BeerDescription
                  key={beer.descript}
                  description={beer.descript}
                />
              )}
              {collectionNames.length > 0 && (
                <AppText color="textSecondary" style={styles.collections}>
                  In {collectionNames.join(", ")}
                </AppText>
              )}
            </View>

            <View style={styles.actions}>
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
              <Button
                variant="highlight"
                label={tried ? "Tried" : "Mark tried"}
                onPress={() => void submit(tried ? "remove" : "try")}
                disabled={mutationsDisabled}
                loading={writePending || !!pendingStatus}
                loadingAccessibilityLabel="Updating your Passport"
                accessibilityLabel={
                  tried ? "Remove beer from tried list" : "Mark beer as tried"
                }
                style={[
                  styles.primaryAction,
                  mutationsDisabled &&
                    !writePending &&
                    !pendingStatus &&
                    styles.unavailableAction,
                ]}
              />
              <View style={styles.secondaryActions}>
                <TouchableOpacity
                  style={[
                    styles.outlineAction,
                    styles.likeAction,
                    { borderColor: theme.colors.border },
                    mutationsDisabled && styles.unavailableAction,
                  ]}
                  onPress={() => void submit(liked ? "unlike" : "like")}
                  disabled={mutationsDisabled}
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: mutationsDisabled,
                    selected: liked,
                  }}
                  accessibilityLabel={liked ? "Unlike beer" : "Like beer"}
                >
                  <Ionicons
                    name={liked ? "heart" : "heart-outline"}
                    size={22}
                    color={theme.colors.title}
                    accessible={false}
                  />
                  <AppText weight="semibold">
                    {liked ? "Unlike" : "Like"}
                  </AppText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.outlineAction,
                    styles.shareAction,
                    { borderColor: theme.colors.border },
                  ]}
                  onPress={() => void customShare()}
                  accessibilityRole="button"
                  accessibilityLabel="Share beer"
                >
                  <Ionicons
                    name="share-outline"
                    size={22}
                    color={theme.colors.title}
                    accessible={false}
                  />
                </TouchableOpacity>
              </View>
              {failedAction && (
                <View accessibilityRole="alert">
                  <AppText color="danger">
                    {mutationFailures[failedAction]}
                  </AppText>
                </View>
              )}
            </View>

            {confirmedTried && tried && (
              <View accessibilityRole="alert">
                <Card
                  color="surfaceMuted"
                  elevation="none"
                  radius="xl"
                  padding="xl"
                  style={styles.savedConfirmation}
                >
                  <View style={styles.savedHeading}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={theme.colors.accentEarned}
                    />
                    <AppText variant="title" color="title">
                      Saved to your Passport
                    </AppText>
                  </View>
                  <AppText variant="body" color="textSecondary">
                    {beer.name} is now in Tried.
                  </AppText>
                  <Button
                    label="View Passport"
                    accessibilityLabel="View your Passport"
                    variant="highlight"
                    onPress={() => navigation.navigate("YourBeers")}
                    style={styles.passportButton}
                  />
                  <Button
                    label="Continue discovering"
                    accessibilityLabel="Continue discovering beers"
                    variant="ghost"
                    onPress={leave}
                  />
                </Card>
              </View>
            )}
          </View>
        )}
      </ScrollView>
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

function CoastArtwork({ showPint = false }: { showPint?: boolean }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const height = Math.min((width - 40) * 0.48, 200);
  return (
    <View
      style={[styles.artwork, { height: showPint ? height : height * 0.52 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[
          styles.coastFrame,
          showPint
            ? { height: height * 0.55, bottom: height * 0.13 }
            : styles.recoveryCoast,
          theme.mode === "dark" && styles.nightArtwork,
        ]}
      >
        <Image
          source={lighthouseCoast}
          resizeMode="cover"
          style={[styles.coast, !showPint && styles.recoveryCoastImage]}
        />
      </View>
      {showPint && (
        <View
          style={[
            styles.pintFrame,
            { width: height * 0.49, height: height * 0.86 },
            theme.mode === "dark" && styles.nightArtwork,
          ]}
        >
          <Image
            source={standardPint}
            resizeMode="contain"
            style={styles.pint}
          />
        </View>
      )}
    </View>
  );
}

function DetailRow({
  icon,
  label,
}: {
  icon: "business" | "beer" | "water";
  label: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={[styles.detailRow, { borderBottomColor: theme.colors.divider }]}
    >
      {icon === "beer" ? (
        <MaterialCommunityIcons
          name="hops"
          accessible={false}
          size={20}
          color={theme.colors.title}
        />
      ) : (
        <Ionicons
          name={icon === "business" ? "business-outline" : "water-outline"}
          accessible={false}
          size={20}
          color={theme.colors.title}
        />
      )}
      <AppText variant="bodySmall" weight="semibold" style={styles.detailText}>
        {label}
      </AppText>
    </View>
  );
}

export default BeerScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { paddingBottom: 24 },
  centeredContent: { flexGrow: 1, justifyContent: "center" },
  recoveryContent: { paddingBottom: 80 },
  navigation: { paddingHorizontal: 16 },
  backButton: {
    alignSelf: "flex-start",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  artwork: { marginHorizontal: 20, alignSelf: "stretch" },
  coastFrame: {
    position: "absolute",
    left: 0,
    right: 0,
    borderRadius: 16,
    overflow: "hidden",
  },
  coast: { width: "100%", height: "100%" },
  recoveryCoast: { top: 0, bottom: 0, left: "8%", right: "8%" },
  recoveryCoastImage: { position: "absolute", right: 0, width: "148%" },
  nightArtwork: { opacity: 0.88 },
  pintFrame: {
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    borderRadius: 24,
    marginRight: "12%",
  },
  pint: { width: "300%", height: "100%" },
  details: { paddingHorizontal: 20, paddingTop: 8 },
  title: {
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
    fontSize: 36,
    marginBottom: 12,
  },
  detailRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  detailText: { flex: 1 },
  description: { marginTop: 12 },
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
  collections: { marginTop: 8 },
  statusContainer: { alignItems: "center", gap: 8 },
  actions: { gap: 12, paddingHorizontal: 20, paddingTop: 20 },
  primaryAction: { minHeight: 56, borderRadius: 14 },
  outlineAction: { minHeight: 52, borderRadius: 14, borderWidth: 1 },
  secondaryActions: { flexDirection: "row", gap: 10 },
  likeAction: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  shareAction: { width: 68, alignItems: "center", justifyContent: "center" },
  unavailableAction: { opacity: 0.55 },
  recovery: { alignItems: "center", paddingHorizontal: 20, gap: 12 },
  recoveryTitle: {
    maxWidth: 330,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
    fontSize: 32,
  },
  recoveryMessage: { maxWidth: 280 },
  recoveryActions: { alignSelf: "stretch", gap: 12, marginTop: 24 },
  savedConfirmation: { marginHorizontal: 18, marginTop: 18, gap: 12 },
  savedHeading: { alignItems: "center", flexDirection: "row", gap: 10 },
  passportButton: { marginTop: 4 },
});
