import React from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { YourBadgesProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { EarnedBadgeStamp } from "../../components/EarnedBadgeStamp";
import { useTheme } from "../../theme/ThemeProvider";
import { useYourBadges } from "./useYourBadges";

const YourBadgesScreen = (props: YourBadgesProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const badgesQuery = useYourBadges();
  const userBadges = badgesQuery.isSuccess
    ? badgesQuery.data.filter((badge) => badge.earned)
    : undefined;

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppText
          variant="display"
          color="title"
          accessibilityRole="header"
          style={styles.title}
        >
          My Badges
        </AppText>
        {badgesQuery.isPending && !badgesQuery.isPaused && (
          <ActivityIndicator
            size="large"
            color={theme.colors.highlight}
            accessibilityLabel="Loading badges"
          />
        )}
        {(badgesQuery.isError ||
          (badgesQuery.isPaused && !badgesQuery.data)) && (
          <View style={styles.message}>
            <AppText variant="body" color="textSecondary" align="center">
              Your badges could not be loaded. Check your connection and retry.
            </AppText>
            <Button
              label="Retry"
              accessibilityLabel="Retry loading badges"
              variant="highlight"
              onPress={() => void badgesQuery.refetch()}
            />
          </View>
        )}
        {!!userBadges?.length && (
          <View style={styles.stamps}>
            {userBadges.map((badge) => (
              <EarnedBadgeStamp
                key={badge.id}
                name={badge.collection.name}
                onPress={() =>
                  navigation.navigate("Collection", {
                    collection_id: badge.collection.id,
                  })
                }
              />
            ))}
          </View>
        )}
        {badgesQuery.isSuccess && userBadges?.length === 0 && (
          <View style={styles.message}>
            <AppText variant="body" color="textSecondary" align="center">
              You have no badges yet!
            </AppText>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default YourBadgesScreen;

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 18,
  },
  title: { marginBottom: 4 },
  stamps: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  message: { alignItems: "center", gap: 14, paddingVertical: 16 },
});
