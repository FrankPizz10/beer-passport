import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { CommonNavButtonProps } from "../../app/navigationTypes";
import { useNavigation } from "@react-navigation/native";
import { getAuthInstance } from "../../auth/firebase";
import { createAccountDeletionFlow } from "../../auth/deletionClient";
import type { DeletionState } from "../../auth/deletion";
import { useTheme } from "../../theme/ThemeProvider";

/**
 * Delete-account confirmation and progress UI (P0.4).
 *
 * Runs the orchestrated deletion flow (`auth/deletion.ts`): the
 * backend account is deleted and VERIFIED first, then the Firebase
 * identity. Each stage's progress and failure is surfaced distinctly
 * here — a failed backend step offers a retry and never touches the
 * identity; a partial failure (data deleted, identity remains) says
 * so and resumes at the identity step; Firebase's recent-login
 * requirement opens the re-authentication prompt below. The flow is
 * bound to the UID that started it: if the signed-in account changes
 * mid-deletion it aborts (`abortedSessionChanged`) rather than acting
 * under the wrong identity; a failed save of the completed-step
 * marker is its own state (`stagePersistenceFailed`) with an explicit
 * Continue; and an unverifiable backend state after a restart is
 * `backendAmbiguous`. There is no success path until both steps have
 * completed.
 */
const DeleteAccountButton = (props: CommonNavButtonProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();
  const [flow] = useState(() => createAccountDeletionFlow());
  const [flowState, setFlowState] = useState<DeletionState>(() =>
    flow.getState(),
  );
  const [password, setPassword] = useState("");
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => flow.subscribe(setFlowState), [flow]);

  useEffect(() => {
    if (flowState.status === "complete") {
      // The Firebase identity is gone; the auth observer moves the
      // session to signedOut on its own. Just leave the account area —
      // unless a different account has signed in meanwhile, in which
      // case this completion must not disturb that session.
      if (!getAuthInstance()?.currentUser) {
        navigation.replace("Login");
      }
    }
  }, [flowState.status, navigation]);

  const handleDeleteAccount = async () => {
    const uid = getAuthInstance()?.currentUser?.uid ?? null;
    if (!uid) {
      setStartError("You are not signed in, so there is nothing to delete.");
      return;
    }
    setStartError(null);
    await flow.start(uid);
  };

  const busy =
    flowState.status === "deletingBackend" ||
    flowState.status === "deletingIdentity";

  return (
    <View style={styles.container}>
      {(flowState.status === "idle" ||
        flowState.status === "backendFailed" ||
        flowState.status === "backendAmbiguous") && (
        <TouchableOpacity
          style={[styles.button, { backgroundColor: theme.colors.danger }]}
          onPress={handleDeleteAccount}
          disabled={busy}
        >
          <Text
            style={[styles.buttonText, { color: theme.colors.dangerText }]}
            maxFontSizeMultiplier={1.2}
          >
            {flowState.status === "backendFailed"
              ? "Retry Delete"
              : flowState.status === "backendAmbiguous"
                ? "Try Again"
                : "Confirm Delete"}
          </Text>
        </TouchableOpacity>
      )}

      {busy && (
        <View style={styles.statusBox}>
          <ActivityIndicator color={theme.colors.danger} />
          <Text
            style={[styles.statusText, { color: theme.colors.textPrimary }]}
            maxFontSizeMultiplier={1.2}
          >
            {flowState.status === "deletingBackend"
              ? "Deleting your account data…"
              : "Removing your sign-in…"}
          </Text>
          <Text
            style={[styles.statusText, { color: theme.colors.textPrimary }]}
            maxFontSizeMultiplier={1.2}
          >
            Stay signed in as this account until deletion finishes — signing out
            or switching accounts will stop the deletion.
          </Text>
        </View>
      )}

      {startError && (
        <Text
          style={[styles.errorText, { color: theme.colors.danger }]}
          maxFontSizeMultiplier={1.2}
        >
          {startError}
        </Text>
      )}

      {flowState.status === "backendFailed" && (
        <Text
          style={[styles.errorText, { color: theme.colors.danger }]}
          maxFontSizeMultiplier={1.2}
        >
          {flowState.message} Your sign-in was not removed.
        </Text>
      )}

      {flowState.status === "backendAmbiguous" && (
        <Text
          style={[styles.errorText, { color: theme.colors.danger }]}
          maxFontSizeMultiplier={1.2}
        >
          {flowState.message}
        </Text>
      )}

      {flowState.status === "abortedSessionChanged" && (
        <Text
          style={[styles.errorText, { color: theme.colors.danger }]}
          maxFontSizeMultiplier={1.2}
        >
          {flowState.message}
        </Text>
      )}

      {flowState.status === "stagePersistenceFailed" && (
        <View style={styles.statusBox}>
          <Text
            style={[styles.errorText, { color: theme.colors.danger }]}
            maxFontSizeMultiplier={1.2}
          >
            {flowState.message}
          </Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.danger }]}
            onPress={() => flow.retry()}
          >
            <Text
              style={[styles.buttonText, { color: theme.colors.dangerText }]}
              maxFontSizeMultiplier={1.2}
            >
              Continue
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {flowState.status === "requiresReauthentication" && (
        <View style={styles.statusBox}>
          {flowState.provider === null ? (
            <>
              <Text
                style={[styles.statusText, { color: theme.colors.textPrimary }]}
                maxFontSizeMultiplier={1.2}
              >
                For security, confirm your password to finish deleting your
                account. Your account data has already been deleted.
              </Text>
              {flowState.message && (
                <Text
                  style={[styles.errorText, { color: theme.colors.danger }]}
                  maxFontSizeMultiplier={1.2}
                >
                  {flowState.message}
                </Text>
              )}
              <TextInput
                style={[
                  styles.passwordInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                placeholder="Password"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={[
                  styles.button,
                  { backgroundColor: theme.colors.danger },
                ]}
                onPress={() => flow.reauthenticateAndResume(password)}
              >
                <Text
                  style={[
                    styles.buttonText,
                    { color: theme.colors.dangerText },
                  ]}
                  maxFontSizeMultiplier={1.2}
                >
                  Re-authenticate and Delete
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text
                style={[styles.statusText, { color: theme.colors.textPrimary }]}
                maxFontSizeMultiplier={1.2}
              >
                For security, confirm it is you with{" "}
                {flowState.provider === "google.com" ? "Google" : "Apple"} to
                finish deleting your account. Your account data has already been
                deleted.
              </Text>
              {flowState.message && (
                <Text
                  style={[styles.errorText, { color: theme.colors.danger }]}
                  maxFontSizeMultiplier={1.2}
                >
                  {flowState.message}
                </Text>
              )}
              <TouchableOpacity
                style={[
                  styles.button,
                  { backgroundColor: theme.colors.danger },
                ]}
                onPress={() =>
                  flow.reauthenticateWithProviderAndResume(flowState.provider!)
                }
              >
                <Text
                  style={[
                    styles.buttonText,
                    { color: theme.colors.dangerText },
                  ]}
                  maxFontSizeMultiplier={1.2}
                >
                  Confirm with{" "}
                  {flowState.provider === "google.com" ? "Google" : "Apple"} and
                  Delete
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {flowState.status === "partialFailure" && (
        <View style={styles.statusBox}>
          <Text
            style={[styles.errorText, { color: theme.colors.danger }]}
            maxFontSizeMultiplier={1.2}
          >
            {flowState.message}
          </Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.danger }]}
            onPress={() => flow.retry()}
          >
            <Text
              style={[styles.buttonText, { color: theme.colors.dangerText }]}
              maxFontSizeMultiplier={1.2}
            >
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {flowState.status === "failed" && (
        <Text
          style={[styles.errorText, { color: theme.colors.danger }]}
          maxFontSizeMultiplier={1.2}
        >
          {flowState.message}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  button: {
    height: 50,
    padding: 10,
    width: 300,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  buttonText: {
    fontSize: Dimensions.get("window").width / 20,
    fontWeight: "bold",
  },
  statusBox: {
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
    width: 300,
  },
  statusText: {
    fontSize: 16,
    textAlign: "center",
    marginTop: 8,
  },
  errorText: {
    fontSize: 16,
    textAlign: "center",
    marginTop: 10,
    width: 300,
  },
  passwordInput: {
    height: 50,
    width: 300,
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    marginTop: 10,
  },
});

export default DeleteAccountButton;
