import React, { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useAuthUid } from "../../api/auth";
import { fetchAllUsers } from "../../api/legacyRequests";
import { Button } from "../../components/Button";
import { AppText } from "../../components/AppText";
import { useTheme } from "../../theme/ThemeProvider";
import { socialKeys } from "./keys";
import { SocialArtwork } from "./SocialArtwork";
import { SocialState, UserRow } from "./SocialPrimitives";
import { SearchRelationship } from "./SearchRelationship";

export function PeopleSearch({
  value,
  onChange,
  ownId,
  onOpen,
}: {
  value: string;
  onChange: (value: string) => void;
  ownId: number;
  onOpen: (id: number) => void;
}) {
  const theme = useTheme();
  const uid = useAuthUid();
  const term = value.trim().toLocaleLowerCase();
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSettled(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const directory = useQuery({
    queryKey: socialKeys.directory(uid ?? "signed-out"),
    queryFn: fetchAllUsers,
    enabled: uid !== null && settled.length > 0 && settled === term,
    staleTime: 60_000,
    retry: false,
  });
  const matches = (directory.data ?? []).filter(
    (user) =>
      user.id !== ownId && user.user_name.toLocaleLowerCase().includes(settled),
  );
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
        }}
      >
        <SocialArtwork name="search" />
        <TextInput
          accessibilityLabel="Search usernames"
          placeholder="Search people"
          placeholderTextColor={theme.colors.textSecondary}
          value={value}
          onChangeText={onChange}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={{
            flex: 1,
            minHeight: 52,
            borderWidth: theme.borderWidths.thin,
            borderColor: theme.colors.borderMuted,
            borderRadius: theme.radii.md,
            paddingHorizontal: theme.spacing.md,
            color: theme.colors.textPrimary,
            backgroundColor: theme.colors.surface,
          }}
        />
      </View>
      {term.length > 0 &&
        (settled !== term || directory.isPending ? (
          <SocialState title="Loading people" loading />
        ) : directory.isError ? (
          <SocialState
            title="Search unavailable"
            detail="People could not be loaded."
            action={
              <Button
                label="Retry"
                accessibilityLabel="Retry user search"
                variant="highlight"
                onPress={() => void directory.refetch()}
              />
            }
          />
        ) : matches.length === 0 ? (
          <SocialState title="No people found" detail="Try another username." />
        ) : (
          <View style={{ gap: theme.spacing.md }}>
            {matches.slice(0, 20).map((user) => (
              <View key={user.id} style={{ gap: theme.spacing.xs }}>
                <UserRow user={user} onPress={() => onOpen(user.id)} />
                <SearchRelationship
                  id={user.id}
                  privateAccount={user.private}
                />
              </View>
            ))}
            {matches.length > 20 && (
              <AppText color="textSecondary">
                Refine your search to see more people.
              </AppText>
            )}
          </View>
        ))}
    </View>
  );
}
