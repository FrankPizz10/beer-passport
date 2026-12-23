import React, { useContext, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { CreateAccountProps } from "../../app/navigationTypes";
import { useNavigation } from "@react-navigation/native";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../../auth/firebase";
import { getErrorMessage } from "../../shared/utils";
import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from "obscenity";
import AuthContext, { checkUserExists } from "../../auth/AuthContext";
import { checkServerConnected } from "../../api/legacyRequests";
import { provisionProfileWithApi } from "../../auth/provisioningClient";
import {
  isAppleSignInAvailable,
  isGoogleSignInConfigured,
  providerSignInFlow,
} from "../../auth/providersClient";
import type { SocialProviderId } from "../../auth/providers";
import { analytics } from "../../analytics";
import { AuthField, AuthPage, authStyles } from "./AuthForm";
import { Button } from "../../components/Button";
import { AppText } from "../../components/AppText";

export const ProfanityMatcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

const CreateNewAccount = (props: CreateAccountProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [age, setAge] = useState("");
  const [username, setUsername] = useState("");
  const [busyMethod, setBusyMethod] = useState<
    "email" | SocialProviderId | null
  >(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [formError, setFormError] = useState("");
  const [completedUid, setCompletedUid] = useState<string | null>(null);
  const navigatedUid = useRef<string | null>(null);

  const navigation = useNavigation<(typeof props)["navigation"]>();

  const authContext = useContext(AuthContext);

  // Ensure that authContext is defined
  if (!authContext) {
    throw new Error("useContext must be used within an AuthProvider");
  }

  const { setCreateUser, setServerConnected, refreshProfile, session } =
    authContext;

  // The Firebase observer can report the new identity after provisioning
  // succeeds. The authenticated navigator is registered only for that UID,
  // so wait for the observer instead of dropping a premature replace action.
  useEffect(() => {
    if (
      completedUid &&
      session.status === "signedIn" &&
      session.uid === completedUid &&
      navigatedUid.current !== completedUid
    ) {
      navigatedUid.current = completedUid;
      navigation.replace("BottomTabNavigator");
    }
  }, [completedUid, navigation, session]);

  useEffect(() => {
    let cancelled = false;
    isAppleSignInAvailable().then((available) => {
      if (!cancelled) setAppleAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const validateInputs = () => {
    let message = "";
    if (email.length < 1) {
      message = "Please enter an email address.";
    }
    const ageInt = parseInt(age);
    if (!message && (isNaN(ageInt) || ageInt < 21))
      message = "You must be at least 21 years old.";
    if (!message && username.length < 1) message = "Please enter a username.";
    if (!message && username.length > 16)
      message = "Username cannot be longer than 16 characters.";
    if (!message && ProfanityMatcher.hasMatch(username))
      message = "Username contains profanity.";
    if (!message && password.length < 1) message = "Please enter a password.";
    if (!message && confirmPassword.length < 1)
      message = "Please confirm your password.";
    if (!message && confirmPassword !== password)
      message = "Passwords do not match.";
    setFormError(message);
    return message.length === 0;
  };

  const handleSignUp = async () => {
    if (busyMethod) return;
    if (!validateInputs()) return;
    setBusyMethod("email");
    // Connectivity is probed FRESH here, never read from the context
    // flag: that flag is a mount-time/onlineManager signal and can be
    // stale in either direction (P0.9 review finding 5). The probe's
    // only job is deciding whether the availability pre-check can
    // run — the check is SKIPPED, not failed, when the API is
    // unreachable, and sign-up itself never hard-fails on
    // connectivity: the identity is created with Firebase (which has
    // its own reachability), and if the profile step cannot complete
    // the user lands in the recoverable provisioning path below. The
    // fresh result also refreshes the context flag for other screens.
    const reachable = await checkServerConnected();
    setServerConnected(reachable);
    try {
      // Availability pre-check for a NEW registration only (the
      // login screen's preflight was removed in P0.9: it blocked
      // sign-in during outages and leaked registered emails). The
      // server stays authoritative — it enforces uniqueness itself,
      // so skipping the check during an outage loses nothing: a
      // duplicate surfaces as Firebase's email-already-in-use or the
      // provisioning conflict outcome instead.
      if (reachable) {
        let existsRes: Awaited<ReturnType<typeof checkUserExists>> | null =
          null;
        try {
          existsRes = await checkUserExists(email, username);
        } catch {
          // A failed pre-check is a skipped pre-check (see above).
          existsRes = null;
        }
        if (existsRes?.exists) {
          if (existsRes.type === "email") {
            setFormError("Email already exists.");
          } else {
            setFormError("Username already exists.");
          }
          return;
        }
      }
      const userCredentials = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );
      // P0.11: the identity was created; the method is logged here,
      // the profile completion below. A failed create logs nothing.
      analytics.log("sign_up", { method: "password" });
      const userUID = userCredentials.user.uid;
      const outcome = await provisionProfileWithApi({
        uid: userUID,
        email,
        userName: username,
        age: parseInt(age),
      });
      if (outcome.status === "created" || outcome.status === "alreadyExisted") {
        // P0.11: the profile now exists (provisioned here, inline).
        analytics.log("profile_completed");
        //sendEmailVerification(userCredentials.user);
        setCreateUser(userCredentials.user);
        // The profile loader may already hold a `missing` result for
        // this brand-new identity (its first load raced the create);
        // force a refetch so the app settles on the loaded profile.
        refreshProfile();
        setCompletedUid(userUID);
        return;
      }
      // The Firebase identity exists but the profile step did not
      // complete. The identity is KEPT (P0.9): deleting it was the
      // pre-P0.9 rollback, and it destroyed a valid account over a
      // recoverable failure. Provisioning resumes on the completion
      // screen — now, or at any later sign-in, via the profile
      // loader's `missing` state — and its retry cannot duplicate
      // the profile or the identity (see auth/provisioning.ts).
      providerSignInFlow.setPendingProvisioning({
        uid: userUID,
        email,
        displayName: null,
        userName: username,
        age,
      });
      setFormError(
        `${outcome.message} Your account was created — finish setting it up to continue.`,
      );
      navigation.replace("CompleteProfile");
    } catch (error: any) {
      const errorCode = error.code;
      console.log(error);
      setFormError(getErrorMessage(errorCode, reachable));
    } finally {
      setBusyMethod(null);
    }
  };

  const handleProviderSignIn = async (provider: SocialProviderId) => {
    if (busyMethod) return;
    setBusyMethod(provider);
    try {
      const outcome =
        provider === "google.com"
          ? await providerSignInFlow.signInWithGoogle()
          : await providerSignInFlow.signInWithApple();
      switch (outcome.status) {
        case "signedIn":
          // P0.11: success only, method only — same rule as the
          // login screen: a profile-less identity is a first
          // sign-up, an existing profile is a return sign-in.
          analytics.log(
            outcome.profileStatus === "missing" ? "sign_up" : "login",
            {
              method: provider === "google.com" ? "google" : "apple",
            },
          );
          // New identity without a profile: the flow captured the
          // provisioning context; completion collects user_name and
          // age. An existing profile enters the app directly.
          if (outcome.profileStatus === "missing") {
            navigation.replace("CompleteProfile");
          } else {
            setCompletedUid(outcome.uid);
          }
          break;
        case "cancelled":
          break;
        case "linkingRequired":
          // The email already has an account: the user signs in with
          // the existing method on the login screen, and the pending
          // credential links there.
          setFormError(outcome.message);
          navigation.replace("Login");
          break;
        case "unavailable":
        case "error":
          setFormError(outcome.message);
          break;
      }
    } finally {
      setBusyMethod(null);
    }
  };

  return (
    <AuthPage title="Create your account">
      <View style={authStyles.body}>
        {formError ? (
          <AppText color="danger" accessibilityRole="text">
            {formError}
          </AppText>
        ) : null}
        <AuthField
          label="Email address"
          value={email}
          onChangeText={(text) => setEmail(text.replace(/\s/g, ""))}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="next"
        />
        <AuthField
          label="Age"
          value={age}
          onChangeText={(text) => setAge(text.replace(/\s/g, ""))}
          keyboardType="number-pad"
          returnKeyType="next"
        />
        <AuthField
          label="Username"
          value={username}
          onChangeText={(text) => setUsername(text.replace(/\s/g, ""))}
          autoCapitalize="none"
          returnKeyType="next"
        />
        <AuthField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="next"
        />
        <AuthField
          label="Confirm password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="done"
          onSubmitEditing={handleSignUp}
        />
        <View style={authStyles.actions}>
          <Button
            label={
              busyMethod === "email" ? "Creating account…" : "Create account"
            }
            accessibilityLabel="Create account with email"
            onPress={handleSignUp}
            loading={busyMethod === "email"}
            disabled={busyMethod !== null}
          />
          <Button
            variant="highlight"
            label={
              busyMethod === "google.com"
                ? "Connecting…"
                : "Sign up with Google"
            }
            accessibilityLabel="Sign up with Google"
            onPress={() => handleProviderSignIn("google.com")}
            disabled={busyMethod !== null || !isGoogleSignInConfigured()}
            loading={busyMethod === "google.com"}
          />
          {appleAvailable && (
            <Button
              variant="highlight"
              label={
                busyMethod === "apple.com"
                  ? "Connecting…"
                  : "Sign up with Apple"
              }
              accessibilityLabel="Sign up with Apple"
              onPress={() => handleProviderSignIn("apple.com")}
              disabled={busyMethod !== null}
              loading={busyMethod === "apple.com"}
            />
          )}
        </View>
      </View>
    </AuthPage>
  );
};

export default CreateNewAccount;
