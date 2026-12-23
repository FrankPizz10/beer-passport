import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { SearchUsersProps } from "../../app/navigationTypes";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { useAuthContext } from "../../auth/AuthContext";
import { fetchAllUsers } from "../../api/legacyRequests";
import type { User } from "../../types/models";
import { useTheme } from "../../theme/ThemeProvider";
import { SocialState, UserRow } from "../social/SocialPrimitives";

export default function SearchUsersScreen(props: SearchUsersProps) {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const { profile } = useAuthContext();
  const [users, setUsers] = useState<User[]>([]);
  const [term, setTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      setUsers(await fetchAllUsers());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    void fetchAllUsers()
      .then((data) => {
        if (active) setUsers(data);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const currentId =
    profile.status === "loaded" ? profile.profile.id : undefined;
  const results = useMemo(
    () =>
      users.filter(
        (user) =>
          user.id !== currentId &&
          user.user_name
            .toLocaleLowerCase()
            .includes(term.trim().toLocaleLowerCase()),
      ),
    [currentId, term, users],
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View
        style={{
          flex: 1,
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.md,
          gap: theme.spacing.md,
        }}
      >
        <ContextualBackButton
          label="Friends"
          onPress={() => navigation.goBack()}
        />
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="display" color="title" accessibilityRole="header">
            Find friends
          </AppText>
          <AppText variant="bodySmall" color="textSecondary">
            Search by username to view a public profile.
          </AppText>
        </View>
        <TextInput
          accessibilityLabel="Search usernames"
          placeholder="Search usernames"
          placeholderTextColor={theme.colors.textSecondary}
          value={term}
          onChangeText={setTerm}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={{
            minHeight: 52,
            borderWidth: theme.borderWidths.thin,
            borderColor: theme.colors.borderMuted,
            borderRadius: theme.radii.md,
            paddingHorizontal: theme.spacing.md,
            color: theme.colors.textPrimary,
            backgroundColor: theme.colors.surface,
          }}
        />
        {loading ? (
          <SocialState title="Loading people" loading />
        ) : error ? (
          <SocialState
            title="Search unavailable"
            detail="People could not be loaded."
            action={
              <Button
                label="Retry"
                accessibilityLabel="Retry user search"
                variant="highlight"
                onPress={() => void load()}
              />
            }
          />
        ) : results.length === 0 ? (
          <SocialState
            title={term.trim() ? "No people found" : "No people to show"}
            detail={
              term.trim()
                ? "Try another username."
                : "Try searching again later."
            }
          />
        ) : (
          <ScrollView
            contentContainerStyle={{
              gap: theme.spacing.sm,
              paddingBottom: theme.spacing.xxxl,
            }}
            keyboardShouldPersistTaps="handled"
          >
            {results.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                onPress={() =>
                  navigation.navigate("FriendProfile", { friend_id: user.id })
                }
              />
            ))}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}
