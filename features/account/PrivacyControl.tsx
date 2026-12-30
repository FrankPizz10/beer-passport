import React, { useState } from "react";
import { Switch, View } from "react-native";
import { getAuthInstance } from "../../auth/firebase";
import { useAuthContext } from "../../auth/AuthContext";
import { AppText } from "../../components/AppText";
import { ConfirmationDialog } from "../../components/ConfirmationDialog";
import { SuccessNotice } from "../../components/SharedState";
import { useTheme } from "../../theme/ThemeProvider";
import { updateAccountPrivacy } from "./api";

/** Privacy is displayed from the confirmed profile and changes only after a verified write. */
export function PrivacyControl() {
  const { profile, refreshProfile } = useAuthContext();
  const theme = useTheme();
  const [pending, setPending] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmed, setConfirmed] = useState<{
    uid: string;
    value: boolean;
  } | null>(null);
  if (profile.status !== "loaded") return null;
  const value =
    confirmed && confirmed.uid === profile.uid
      ? confirmed.value
      : profile.profile.private;
  async function submit() {
    if (pending === null || busy || profile.status !== "loaded") return;
    if (getAuthInstance()?.currentUser?.uid !== profile.uid) {
      setFailed(true);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await updateAccountPrivacy(profile.profile.id, pending);
      setConfirmed({ uid: profile.uid, value: pending });
      setSaved(true);
      setPending(null);
      refreshProfile();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.md,
        }}
      >
        <View style={{ flex: 1 }}>
          <AppText weight="semibold">Private account</AppText>
          <AppText variant="bodySmall" color="textSecondary">
            Approve new followers before they see your activity.
          </AppText>
        </View>
        <Switch
          accessibilityLabel="Private account"
          value={value}
          disabled={busy || pending !== null}
          onValueChange={(next) => {
            setFailed(false);
            setSaved(false);
            setPending(next);
          }}
        />
      </View>
      {pending !== null && (
        <ConfirmationDialog
          visible
          title="Change account privacy?"
          detail={
            pending
              ? "Make your account private? Existing followers keep access."
              : "Make your account public? Pending requests will remain pending."
          }
          busy={busy}
          confirmLabel="Confirm privacy change"
          cancelLabel="Cancel privacy change"
          onConfirm={() => void submit()}
          onCancel={() => {
            setPending(null);
            setFailed(false);
          }}
        >
          {failed && (
            <AppText color="danger" accessibilityRole="text">
              Could not update privacy. Try again.
            </AppText>
          )}
        </ConfirmationDialog>
      )}
      {saved && <SuccessNotice>Privacy settings updated.</SuccessNotice>}
    </View>
  );
}
