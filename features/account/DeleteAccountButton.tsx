import React, { useEffect, useRef, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { CommonNavButtonProps } from "../../app/navigationTypes";
import { getAuthInstance } from "../../auth/firebase";
import { createAccountDeletionFlow } from "../../auth/deletionClient";
import type { DeletionState } from "../../auth/deletion";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useTheme } from "../../theme/ThemeProvider";
import { AuthField } from "../auth/AuthForm";

/** The deletion flow verifies the backend step before touching Firebase. */
export default function DeleteAccountButton({
  onActiveChange,
  ...props
}: CommonNavButtonProps & { onActiveChange?: (active: boolean) => void }) {
  const navigation = useNavigation<typeof props.navigation>();
  const theme = useTheme();
  const [flow] = useState(() => createAccountDeletionFlow());
  const [state, setState] = useState<DeletionState>(() => flow.getState());
  const [password, setPassword] = useState("");
  const [startError, setStartError] = useState("");
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  useEffect(() => flow.subscribe(setState), [flow]);
  useEffect(() => {
    onActiveChange?.(
      starting || (state.status !== "idle" && state.status !== "backendFailed"),
    );
  }, [starting, state.status, onActiveChange]);
  useEffect(() => {
    if (state.status === "complete" && !getAuthInstance()?.currentUser)
      navigation.replace("Login");
  }, [state.status, navigation]);
  async function start() {
    if (startingRef.current) return;
    const uid = getAuthInstance()?.currentUser?.uid;
    if (!uid) {
      setStartError("Sign in before deleting your account.");
      return;
    }
    // The flow reads its persisted stage before publishing a busy state.
    // Lock the dialog before that read can yield to a cancel action.
    startingRef.current = true;
    onActiveChange?.(true);
    setStarting(true);
    setStartError("");
    try {
      await flow.start(uid);
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }
  const busy =
    state.status === "deletingBackend" || state.status === "deletingIdentity";
  return (
    <View style={{ gap: theme.spacing.md }}>
      {(state.status === "idle" ||
        state.status === "backendFailed" ||
        state.status === "backendAmbiguous") && (
        <Button
          variant="danger"
          label={state.status === "idle" ? "Confirm delete" : "Retry delete"}
          accessibilityLabel="Confirm account deletion"
          loading={starting}
          onPress={() => void start()}
        />
      )}
      {busy && (
        <>
          <ActivityIndicator color={theme.colors.danger} />
          <AppText>
            {state.status === "deletingBackend"
              ? "Deleting your account data…"
              : "Removing your sign-in…"}
          </AppText>
          <AppText color="textSecondary">
            Stay signed in until deletion finishes.
          </AppText>
        </>
      )}
      {startError ? <AppText color="danger">{startError}</AppText> : null}
      {"message" in state && state.message ? (
        <AppText color="danger">{state.message}</AppText>
      ) : null}
      {state.status === "backendFailed" && (
        <AppText color="textSecondary">Your sign-in was not removed.</AppText>
      )}
      {(state.status === "stagePersistenceFailed" ||
        state.status === "partialFailure") && (
        <Button
          variant="danger"
          label={
            state.status === "stagePersistenceFailed" ? "Continue" : "Retry"
          }
          accessibilityLabel="Resume account deletion"
          onPress={() => void flow.retry()}
        />
      )}
      {state.status === "requiresReauthentication" && (
        <>
          <AppText>
            Confirm your identity to finish deleting your account. Your account
            data has already been deleted.
          </AppText>
          {state.provider === null ? (
            <>
              <AuthField
                label="Password"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <Button
                variant="danger"
                label="Confirm and delete"
                accessibilityLabel="Reauthenticate and delete"
                disabled={!password}
                onPress={() => void flow.reauthenticateAndResume(password)}
              />
            </>
          ) : (
            <Button
              variant="danger"
              label={`Confirm with ${state.provider === "google.com" ? "Google" : "Apple"} and delete`}
              accessibilityLabel="Confirm provider and delete"
              onPress={() =>
                void flow.reauthenticateWithProviderAndResume(state.provider!)
              }
            />
          )}
        </>
      )}
    </View>
  );
}
