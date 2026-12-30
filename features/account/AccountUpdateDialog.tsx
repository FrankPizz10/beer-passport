import React, { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  View,
} from "react-native";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateEmail,
  updatePassword,
} from "firebase/auth";
import { getAuthInstance } from "../../auth/firebase";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useTheme } from "../../theme/ThemeProvider";
import { AuthField } from "../auth/AuthForm";
import { syncCurrentAccountEmail, type EmailSyncTarget } from "./emailSync";

export function AccountUpdateDialog({
  kind,
  onClose,
  onUpdated,
  onEmailChanged,
}: {
  kind: "email" | "password";
  onClose: () => void;
  onUpdated: () => void;
  onEmailChanged: (target: EmailSyncTarget) => void;
}) {
  const theme = useTheme();
  const openingUid = useRef(getAuthInstance()?.currentUser?.uid);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // If Firebase accepted an email change but the backend did not, retry
  // synchronization with the current Firebase email. The password is no longer needed.
  const [emailChanged, setEmailChanged] = useState<EmailSyncTarget | null>(
    null,
  );
  async function submit() {
    if (busy) return;
    if (
      (!emailChanged && !current) ||
      !next ||
      (kind === "password" && (!confirm || next !== confirm))
    ) {
      setError(
        kind === "password" && next !== confirm
          ? "Passwords do not match."
          : "Complete all required fields.",
      );
      return;
    }
    if (kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      setError("Enter a valid email address.");
      return;
    }
    const user = getAuthInstance()?.currentUser;
    if (!user?.email || user.uid !== openingUid.current) {
      setError("Sign in again to update your account.");
      return;
    }
    setBusy(true);
    setError("");
    let target = emailChanged;
    try {
      if (kind === "email" && target) {
        await syncCurrentAccountEmail(target);
      } else {
        const originalEmail = user.email;
        await reauthenticateWithCredential(
          user,
          EmailAuthProvider.credential(originalEmail, current),
        );
        const active = getAuthInstance()?.currentUser;
        if (active?.uid !== user.uid || active.email !== originalEmail)
          throw new Error("Session changed.");
        if (kind === "password") {
          await updatePassword(active, next);
          if (getAuthInstance()?.currentUser?.uid !== user.uid)
            throw new Error("Session changed.");
        } else {
          const email = next.trim();
          if (email !== originalEmail) await updateEmail(active, email);
          target = { uid: user.uid, email };
          setEmailChanged(target);
          setCurrent("");
          onEmailChanged(target);
          await syncCurrentAccountEmail(target);
        }
      }
      onUpdated();
    } catch {
      setError(
        target
          ? "Your sign-in email changed, but the profile could not be synced. You can retry later."
          : "Could not update your account. Check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: theme.colors.overlay }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: theme.spacing.xl,
          }}
        >
          <View
            style={{
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radii.lg,
              padding: theme.spacing.xl,
              gap: theme.spacing.md,
            }}
          >
            <AppText
              variant="title"
              color="title"
              style={{ fontFamily: theme.fontFamilies.display }}
              accessibilityRole="header"
            >
              Update {kind}
            </AppText>
            {kind === "email" && (
              <AuthField
                label="New email"
                value={next}
                onChangeText={setNext}
                keyboardType="email-address"
                editable={!emailChanged}
              />
            )}
            {!emailChanged && (
              <AuthField
                label="Current password"
                value={current}
                onChangeText={setCurrent}
                secureTextEntry
              />
            )}
            {kind === "password" && (
              <>
                <AuthField
                  label="New password"
                  value={next}
                  onChangeText={setNext}
                  secureTextEntry
                />
                <AuthField
                  label="Confirm password"
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry
                  returnKeyType="done"
                />
              </>
            )}
            {error ? (
              <AppText color="danger" accessibilityRole="text">
                {error}
              </AppText>
            ) : null}
            <Button
              label={emailChanged ? "Retry sync" : "Save changes"}
              accessibilityLabel={
                emailChanged ? "Retry email sync" : `Save ${kind}`
              }
              variant="highlight"
              loading={busy}
              onPress={() => void submit()}
            />
            <Button
              label={emailChanged ? "Close and retry later" : "Cancel"}
              accessibilityLabel={`Cancel ${kind} update`}
              variant="ghost"
              disabled={busy}
              onPress={onClose}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
