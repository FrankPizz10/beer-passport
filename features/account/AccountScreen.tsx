import React, { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { AccountProps } from "../../app/navigationTypes";
import { useAuthContext } from "../../auth/AuthContext";
import { getAuthInstance } from "../../auth/firebase";
import { providerSignInFlow } from "../../auth/providersClient";
import { useStackedControls } from "../../components/ResponsiveControlRow";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ConfirmationDialog } from "../../components/ConfirmationDialog";
import { ScreenLayout } from "../../components/ScreenLayout";
import { useTheme } from "../../theme/ThemeProvider";
import { StackScreenHeader } from "../../components/StackScreenHeader";
import { initials } from "../social/relationship";
import { AccountArtwork } from "./AccountArtwork";
import { DiscoverArtwork } from "../search/DiscoverArtwork";
import { AccountUpdateDialog } from "./AccountUpdateDialog";
import { PrivacyControl } from "./PrivacyControl";
import DeleteAccountButton from "./DeleteAccountButton";
import {
  needsEmailSync,
  syncCurrentAccountEmail,
  type EmailSyncTarget,
} from "./emailSync";

function SettingRow({
  title,
  detail,
  art,
  action,
}: {
  title: string;
  detail: string;
  art?: React.ComponentProps<typeof AccountArtwork>["name"] | "bell";
  action?: React.ReactNode;
}) {
  const theme = useTheme();
  const stacked = useStackedControls();
  return (
    <View
      style={{
        flexDirection: stacked ? "column" : "row",
        alignItems: stacked ? "flex-start" : "center",
        gap: theme.spacing.md,
      }}
    >
      {art === "bell" ? (
        <DiscoverArtwork name="bell" size={40} />
      ) : (
        art && <AccountArtwork name={art} />
      )}
      <View
        style={{
          flex: stacked ? undefined : 1,
          alignSelf: stacked ? "stretch" : undefined,
          gap: theme.spacing.xs,
        }}
      >
        <AppText weight="semibold" color="title">
          {title}
        </AppText>
        <AppText variant="bodySmall" color="textSecondary">
          {detail}
        </AppText>
      </View>
      {action}
    </View>
  );
}

export default function AccountScreen(_props: AccountProps) {
  const navigation = useNavigation<AccountProps["navigation"]>();
  const theme = useTheme();
  const { session, profile, user, refreshProfile, retryProfile } =
    useAuthContext();
  const [dialog, setDialog] = useState<"email" | "password" | null>(null);
  const [panel, setPanel] = useState<"logout" | "delete" | "help" | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletionActive, setDeletionActive] = useState(false);
  const deletionActiveRef = useRef(false);
  const handleDeletionActive = useCallback((active: boolean) => {
    deletionActiveRef.current = active;
    setDeletionActive(active);
  }, []);
  const [notice, setNotice] = useState("");
  const [pendingEmail, setPendingEmail] = useState<EmailSyncTarget | null>(
    null,
  );
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState("");
  const active = getAuthInstance()?.currentUser;
  const target =
    session.status === "signedIn" && active?.uid === session.uid && active.email
      ? { uid: active.uid, email: active.email }
      : null;
  const showEmailSync =
    target &&
    ((pendingEmail?.uid === target.uid &&
      pendingEmail.email === target.email) ||
      needsEmailSync(target.uid, target.email, profile));
  async function retryEmailSync() {
    if (!target || syncBusy) return;
    setSyncBusy(true);
    setSyncError("");
    try {
      await syncCurrentAccountEmail(target);
      setPendingEmail(null);
      refreshProfile();
    } catch {
      setSyncError("Could not sync your sign-in email. Try again later.");
    } finally {
      setSyncBusy(false);
    }
  }
  const passwordAvailable =
    getAuthInstance()?.currentUser?.providerData.some(
      (p) => p.providerId === "password",
    ) ?? false;
  const name = profile.status === "loaded" ? profile.profile.user_name : null;
  const card = {
    borderColor: theme.colors.borderMuted,
    borderWidth: theme.borderWidths.thin,
    gap: theme.spacing.lg,
  };
  async function signOut() {
    if (busy) return;
    setNotice("");
    setBusy(true);
    try {
      await providerSignInFlow.signOut();
      navigation.replace("Login");
    } catch {
      setNotice("Could not sign out. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScreenLayout
      containerStyle={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.xxl,
        gap: theme.spacing.lg,
      }}
    >
      <StackScreenHeader
        title="Account settings"
        backLabel="Back to profile"
        onBack={() => navigation.goBack()}
      />
      <AppText color="textSecondary">
        Manage your profile, privacy and sign-in details.
      </AppText>
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={card}
      >
        {name ? (
          <SettingRow
            title={name}
            detail={`@${name}`}
            action={
              <AppText variant="title" color="title">
                {initials(name)}
              </AppText>
            }
          />
        ) : profile.status === "error" ? (
          <Button
            label="Retry profile"
            accessibilityLabel="Retry loading your profile"
            variant="ghost"
            onPress={retryProfile}
          />
        ) : (
          <AppText color="textSecondary">Loading your profile…</AppText>
        )}
        <SettingRow
          title="Edit profile"
          detail="View your profile and privacy settings."
          art="edit"
          action={
            <Button
              label="Open"
              accessibilityLabel="Open edit profile"
              variant="ghost"
              onPress={() => navigation.navigate("EditProfile")}
            />
          }
        />
        {profile.status === "loaded" && <PrivacyControl />}
      </Card>
      <AppText
        variant="title"
        color="title"
        style={{ fontFamily: theme.fontFamilies.display }}
      >
        Preferences
      </AppText>
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={card}
      >
        <SettingRow
          title="Notifications"
          detail="View your recent updates."
          art="bell"
          action={
            <Button
              label="Open"
              accessibilityLabel="Open notifications"
              variant="ghost"
              onPress={() =>
                navigation.navigate("ActivityTab", { screen: "Notifications" })
              }
            />
          }
        />
        <SettingRow
          title="Appearance"
          detail="Follows your device appearance."
          art="appearance"
        />
        <SettingRow
          title="Help"
          detail="Get help with account access."
          art="help"
          action={
            <Button
              label="Help"
              accessibilityLabel="Account help"
              variant="ghost"
              onPress={() => setPanel(panel === "help" ? null : "help")}
            />
          }
        />
        {panel === "help" && (
          <AppText color="textSecondary">
            If you use email and password, choose Forgot password on the login
            screen to request a reset link. For Google or Apple sign-in, recover
            access with your provider.
          </AppText>
        )}
      </Card>
      <AppText
        variant="title"
        color="title"
        style={{ fontFamily: theme.fontFamilies.display }}
      >
        Sign-in details
      </AppText>
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={card}
      >
        <SettingRow
          title="Email address"
          detail={target?.email ?? user?.email ?? "No email available"}
          action={
            passwordAvailable ? (
              <Button
                label="Update"
                accessibilityLabel="Update email address"
                variant="ghost"
                onPress={() => setDialog("email")}
              />
            ) : undefined
          }
        />
        {showEmailSync && (
          <View style={{ gap: theme.spacing.sm }}>
            <AppText color="textSecondary">
              Your profile email may need to be synced with your sign-in email.
            </AppText>
            {syncError ? <AppText color="danger">{syncError}</AppText> : null}
            <Button
              label="Sync sign-in email"
              accessibilityLabel="Sync sign-in email"
              variant="highlight"
              loading={syncBusy}
              onPress={() => void retryEmailSync()}
            />
          </View>
        )}
        {passwordAvailable && (
          <SettingRow
            title="Password"
            detail="Update your sign-in password."
            action={
              <Button
                label="Update"
                accessibilityLabel="Update password"
                variant="ghost"
                onPress={() => setDialog("password")}
              />
            }
          />
        )}
      </Card>
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={card}
      >
        <SettingRow
          title="Sign out"
          detail="Sign out of this device."
          art="logout"
          action={
            <Button
              label="Sign out"
              accessibilityLabel="Sign out of account"
              variant="ghost"
              onPress={() => {
                setNotice("");
                setPanel("logout");
              }}
            />
          }
        />
        {notice && panel !== "logout" ? (
          <AppText color="danger">{notice}</AppText>
        ) : null}
      </Card>
      <AppText
        variant="title"
        color="title"
        style={{ fontFamily: theme.fontFamilies.display }}
      >
        Danger zone
      </AppText>
      <Card
        color="surface"
        elevation="none"
        radius="lg"
        padding="lg"
        style={card}
      >
        <SettingRow
          title="Delete account"
          detail="Permanently remove your account and data."
          art="delete"
          action={
            <Button
              label="Delete"
              accessibilityLabel="Delete account"
              variant="danger"
              onPress={() => setPanel("delete")}
            />
          }
        />
        {panel === "delete" && (
          <ConfirmationDialog
            visible
            title="Delete your account?"
            detail="This is permanent. You may be asked to verify your identity."
            artwork={<AccountArtwork name="delete" size={56} />}
            destructive
            busy={deletionActive}
            cancelLabel="Cancel account deletion"
            onCancel={() => {
              if (!deletionActiveRef.current) setPanel(null);
            }}
          >
            <DeleteAccountButton
              navigation={navigation}
              onActiveChange={handleDeletionActive}
            />
          </ConfirmationDialog>
        )}
      </Card>
      {panel === "logout" && (
        <ConfirmationDialog
          visible
          title="Sign out of this account?"
          detail="You can sign in again on this device."
          artwork={<AccountArtwork name="logout" size={56} />}
          busy={busy}
          confirmLabel="Confirm sign out"
          cancelLabel="Cancel sign out"
          onCancel={() => {
            setNotice("");
            setPanel(null);
          }}
          onConfirm={() => void signOut()}
        >
          {notice ? <AppText color="danger">{notice}</AppText> : null}
        </ConfirmationDialog>
      )}
      {dialog && (
        <AccountUpdateDialog
          key={dialog}
          kind={dialog}
          onClose={() => setDialog(null)}
          onEmailChanged={setPendingEmail}
          onUpdated={() => {
            if (dialog === "email") setPendingEmail(null);
            setDialog(null);
            setNotice("");
            refreshProfile();
          }}
        />
      )}
    </ScreenLayout>
  );
}
