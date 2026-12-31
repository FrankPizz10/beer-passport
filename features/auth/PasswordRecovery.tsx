import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { sendPasswordResetEmail } from "firebase/auth";
import { getAuthInstance } from "../../auth/firebase";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useStackedControls } from "../../components/ResponsiveControlRow";
import { useTheme } from "../../theme/ThemeProvider";
import { CollectionArtwork } from "../collections/CollectionArtwork";
import { AuthField } from "./AuthForm";
import { LoginArtwork } from "./LoginArtwork";

export function PasswordRecovery({
  initialEmail,
  onClose,
}: {
  initialEmail: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const stacked = useStackedControls();
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send() {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    const auth = getAuthInstance();
    if (!auth) {
      setError("Sign-in is unavailable. Try again.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (failure) {
      if ((failure as { code?: string })?.code === "auth/user-not-found")
        setSent(true);
      else
        setError(
          "Could not send the reset link. Check your connection and try again.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      visible
      transparent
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
              gap: theme.spacing.lg,
            }}
          >
            <CollectionArtwork name="plane" size={56} />
            <AppText
              variant="title"
              color="title"
              accessibilityRole="header"
              adjustsFontSizeToFit={stacked}
              numberOfLines={stacked ? 3 : undefined}
              style={{ fontFamily: theme.fontFamilies.display }}
            >
              Reset your password
            </AppText>
            {sent ? (
              <AppText color="success">
                If an account uses that email, a reset link is on its way.
              </AppText>
            ) : (
              <>
                <AppText color="textSecondary">
                  Enter your email to request a reset link.
                </AppText>
                <AuthField
                  label="Email address"
                  leading={<LoginArtwork name="mail" />}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  error={error}
                  returnKeyType="send"
                  onSubmitEditing={() => void send()}
                />
                <Button
                  label="Send reset link"
                  accessibilityLabel="Send password reset email"
                  variant="highlight"
                  loading={busy}
                  onPress={() => void send()}
                />
              </>
            )}
            <Button
              label={sent ? "Done" : "Close"}
              accessibilityLabel="Close password recovery"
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
