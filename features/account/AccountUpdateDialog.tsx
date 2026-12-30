import React, { useState } from "react";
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
import { syncAccountEmail } from "./api";

export function AccountUpdateDialog({
  kind,
  onClose,
  onUpdated,
}: {
  kind: "email" | "password";
  onClose: () => void;
  onUpdated: () => void;
}) {
  const theme = useTheme();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // If Firebase accepted an email change but the backend did not, retry
  // synchronization with the current Firebase email after reauthentication.
  const [emailChanged, setEmailChanged] = useState(false);
  async function submit() {
    if (busy) return;
    if (
      !current ||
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
    if (!user?.email) {
      setError("Sign in again to update your account.");
      return;
    }
    setBusy(true);
    setError("");
    let changed = emailChanged;
    try {
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(user.email, current),
      );
      if (getAuthInstance()?.currentUser?.uid !== user.uid)
        throw new Error("Session changed");
      if (kind === "password") {
        await updatePassword(user, next);
      } else {
        if (!changed) {
          await updateEmail(user, next);
          changed = true;
          setEmailChanged(true);
        }
        if (getAuthInstance()?.currentUser?.uid !== user.uid)
          throw new Error("Session changed");
        await syncAccountEmail(user.uid, next);
      }
      onUpdated();
    } catch {
      setError(
        changed
          ? "Your sign-in email changed, but the profile could not be synced. Retry to finish."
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
        if (!busy && !emailChanged) onClose();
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
            <AuthField
              label="Current password"
              value={current}
              onChangeText={setCurrent}
              secureTextEntry
            />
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
              accessibilityLabel={`Save ${kind}`}
              variant="highlight"
              loading={busy}
              onPress={() => void submit()}
            />
            {!emailChanged && (
              <Button
                label="Cancel"
                accessibilityLabel={`Cancel ${kind} update`}
                variant="ghost"
                disabled={busy}
                onPress={onClose}
              />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
