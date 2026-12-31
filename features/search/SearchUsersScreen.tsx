import React, { useState } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { SearchUsersProps } from "../../app/navigationTypes";
import { Button } from "../../components/Button";
import { useAuthContext } from "../../auth/AuthContext";
import { useTheme } from "../../theme/ThemeProvider";
import { StackScreenHeader } from "../../components/StackScreenHeader";
import { SocialState } from "../social/SocialPrimitives";
import { PeopleSearch } from "../social/PeopleSearch";
import { socialBackLabel } from "../social/navigation";

/** Compatibility route for existing navigation and analytics callers. */
export default function SearchUsersScreen(props: SearchUsersProps) {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { profile, retryProfile } = useAuthContext();
  const [term, setTerm] = useState("");
  const backLabel = socialBackLabel(
    props.navigation.getState().routes,
    props.route.key,
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.xxxl,
          gap: theme.spacing.md,
        }}
      >
        <StackScreenHeader
          title="Find friends"
          backLabel={backLabel}
          onBack={() => navigation.goBack()}
        />
        {profile.status === "loaded" ? (
          <PeopleSearch
            value={term}
            onChange={setTerm}
            ownId={profile.profile.id}
            onOpen={(id) =>
              navigation.navigate("FriendProfile", { friend_id: id })
            }
          />
        ) : profile.status === "loading" || profile.status === "idle" ? (
          <SocialState title="Loading your profile" loading />
        ) : (
          <SocialState
            title="Your profile is unavailable"
            action={
              <Button
                label="Retry"
                accessibilityLabel="Retry loading your profile"
                variant="highlight"
                onPress={retryProfile}
              />
            }
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
