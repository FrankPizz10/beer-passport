import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { YourBadgesProps } from "../../app/navigationTypes";
import { StackScreenHeader } from "../../components/StackScreenHeader";
import { ReadFeedback, SharedState } from "../../components/SharedState";
import { EarnedBadgeStamp } from "../../components/EarnedBadgeStamp";
import { useTheme } from "../../theme/ThemeProvider";
import { useYourBadges } from "./useYourBadges";

const YourBadgesScreen = (props: YourBadgesProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const badgesQuery = useYourBadges();
  const userBadges =
    badgesQuery.data !== undefined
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
        <StackScreenHeader
          title="My stamps"
          backLabel="Go back"
          onBack={() => navigation.goBack()}
        />
        <ReadFeedback
          query={badgesQuery}
          label="stamps"
          onRetry={() => void badgesQuery.refetch()}
        />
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
        {userBadges?.length === 0 && (
          <SharedState
            kind="empty"
            title="Your first stamp awaits"
            detail="Complete a collection to earn your first stamp."
          />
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
  stamps: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  message: { alignItems: "center", gap: 14, paddingVertical: 16 },
});
