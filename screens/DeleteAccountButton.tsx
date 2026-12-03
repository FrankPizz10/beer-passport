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
import { CommonNavButtonProps } from "../props";
import { useNavigation } from "@react-navigation/native";
import { getAuthInstance } from "../Models/firebase";
import { createAccountDeletionFlow } from "../auth/deletionClient";
import type { DeletionState } from "../auth/deletion";

/**
 * Delete-account confirmation and progress UI (P0.4).
 *
 * Runs the orchestrated deletion flow (`auth/deletion.ts`): the
 * backend account is deleted and VERIFIED first, then the Firebase
 * identity. Each stage's progress and failure is surfaced distinctly
 * here — a failed backend step offers a retry and never touches the
 * identity; a partial failure (data deleted, identity remains) says
 * so and resumes at the identity step; Firebase's recent-login
 * requirement opens the re-authentication prompt below. There is no
 * success path until both steps have completed.
 */
const DeleteAccountButton = (props: CommonNavButtonProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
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
      // session to signedOut on its own. Just leave the account area.
      navigation.replace("Login");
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
      {(flowState.status === "idle" || flowState.status === "backendFailed") && (
        <TouchableOpacity
          style={styles.button}
          onPress={handleDeleteAccount}
          disabled={busy}
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
            {flowState.status === "backendFailed"
              ? "Retry Delete"
              : "Confirm Delete"}
          </Text>
        </TouchableOpacity>
      )}

      {busy && (
        <View style={styles.statusBox}>
          <ActivityIndicator color="red" />
          <Text style={styles.statusText} maxFontSizeMultiplier={1.2}>
            {flowState.status === "deletingBackend"
              ? "Deleting your account data…"
              : "Removing your sign-in…"}
          </Text>
        </View>
      )}

      {startError && (
        <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
          {startError}
        </Text>
      )}

      {flowState.status === "backendFailed" && (
        <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
          {flowState.message} Your sign-in was not removed.
        </Text>
      )}

      {flowState.status === "requiresReauthentication" && (
        <View style={styles.statusBox}>
          <Text style={styles.statusText} maxFontSizeMultiplier={1.2}>
            For security, confirm your password to finish deleting your
            account. Your account data has already been deleted.
          </Text>
          {flowState.message && (
            <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
              {flowState.message}
            </Text>
          )}
          <TextInput
            style={styles.passwordInput}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={styles.button}
            onPress={() =>
              flow.reauthenticateAndResume(password)
            }
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
              Re-authenticate and Delete
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {flowState.status === "partialFailure" && (
        <View style={styles.statusBox}>
          <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
            {flowState.message}
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={() => flow.retry()}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {flowState.status === "failed" && (
        <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>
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
    backgroundColor: "red",
    color: "white",
    height: 50,
    padding: 10,
    width: 300,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  buttonText: {
    color: "white",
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
    color: "black",
    textAlign: "center",
    marginTop: 8,
  },
  errorText: {
    fontSize: 16,
    color: "red",
    textAlign: "center",
    marginTop: 10,
    width: 300,
  },
  passwordInput: {
    height: 50,
    width: 300,
    borderColor: "gray",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    marginTop: 10,
    backgroundColor: "white",
  },
});

export default DeleteAccountButton;
