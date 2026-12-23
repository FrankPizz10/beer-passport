import React, { useContext, useEffect, useRef, useState } from "react";
import { Modal, StyleSheet, TextInput, View } from "react-native";
import { auth } from "../../auth/firebase";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { useNavigation } from "@react-navigation/native";
import { LoginProps } from "../../app/navigationTypes";
import { getErrorMessage } from "../../shared/utils";
import { FirebaseError } from "firebase/app";
import AuthContext from "../../auth/AuthContext";
import {
  isAppleSignInAvailable,
  isGoogleSignInConfigured,
  providerSignInFlow,
} from "../../auth/providersClient";
import type { SocialProviderId } from "../../auth/providers";
import { analytics } from "../../analytics";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { useTheme } from "../../theme/ThemeProvider";
import { AuthField, AuthPage, authStyles } from "./AuthForm";

type BusyMethod = "email" | SocialProviderId;

const LoginScreen = (props: LoginProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [busyMethod, setBusyMethod] = useState<BusyMethod | null>(null);
  const [notice, setNotice] = useState("");
  const [appleAvailable, setAppleAvailable] = useState(false);
  const passwordInputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const theme = useTheme();

  const handleSignUp = async () => {
    navigation.navigate("CreateNewAccount");
  };

  const authContext = useContext(AuthContext);

  // Ensure that authContext is defined
  if (!authContext) {
    throw new Error("useContext must be used within an AuthProvider");
  }

  const { user, serverConnected, profile } = authContext;

  useEffect(() => {
    let cancelled = false;
    isAppleSignInAvailable().then((available) => {
      if (!cancelled) setAppleAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Route by profile state once an identity exists (P0.9): a loaded
  // profile enters the app; a profile the backend could not load
  // (outage) also enters — identity is Firebase's and the app
  // degrades on its own data errors, exactly as before; a profile
  // that authoritatively does not exist routes to profile
  // completion. While the profile is still loading, wait here.
  useEffect(() => {
    if (!user) {
      return;
    }
    if (profile.status !== "idle" && profile.uid !== user.uid) {
      return;
    }
    if (profile.status === "missing") {
      navigation.replace("CompleteProfile");
    } else if (profile.status === "loaded" || profile.status === "error") {
      navigation.replace("BottomTabNavigator");
    }
  }, [user, profile, navigation]);

  const handleLogin = async () => {
    if (busyMethod) return;
    setBusyMethod("email");
    setNotice("");
    try {
      // Firebase identity sign-in proceeds regardless of backend
      // reachability (P0.9 preflight removal): the account-existence
      // check that used to run first both blocked sign-in during an
      // API outage and leaked whether an email was registered. The
      // profile loads separately and recovers on its own.
      await signInWithEmailAndPassword(auth, email, password);
      // P0.11: success only, method only — never the account. A
      // failed sign-in logs nothing.
      analytics.log("login", { method: "password" });
      // If a social sign-in earlier found this email already had an
      // account, the pending provider credential links now — but the
      // link is driven by the auth provider layer (AuthContext), not
      // from here: this sign-in triggers auth-state navigation that
      // can unmount this screen mid-link, so the outcome is recorded
      // on the flow and surfaced by the provider layer's banner on
      // whichever screen the user lands on (P0.9 review finding 2).
    } catch (error: any) {
      const errorCode = error.code;
      setNotice(getErrorMessage(errorCode, serverConnected));
    } finally {
      setBusyMethod(null);
    }
  };

  const handleProviderSignIn = async (provider: SocialProviderId) => {
    if (busyMethod) return;
    setBusyMethod(provider);
    setNotice("");
    try {
      const outcome =
        provider === "google.com"
          ? await providerSignInFlow.signInWithGoogle()
          : await providerSignInFlow.signInWithApple();
      switch (outcome.status) {
        case "signedIn":
          // P0.11: success only, method only. A profile-less
          // identity is a first sign-up (`sign_up`); an existing
          // profile is a return sign-in (`login`). Cancellation,
          // linking-required, unavailable, and error outcomes log
          // nothing.
          analytics.log(
            outcome.profileStatus === "missing" ? "sign_up" : "login",
            {
              method: provider === "google.com" ? "google" : "apple",
            },
          );
          if (outcome.profileStatus === "missing") {
            navigation.replace("CompleteProfile");
          }
          // Otherwise the profile-routing effect above navigates
          // when the session/profile state settles.
          break;
        case "cancelled":
          // The user backed out of the provider sheet: not an
          // error, nothing to show.
          break;
        case "linkingRequired":
          setNotice(outcome.message);
          break;
        case "unavailable":
        case "error":
          setNotice(outcome.message);
          break;
      }
    } finally {
      setBusyMethod(null);
    }
  };

  const handleResetPassword = async () => {
    if (!email || email === "") {
      setEmailError("Please enter an email");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setResetEmailSent(true);
    } catch (error) {
      if (error instanceof FirebaseError) {
        if (error.code === "auth/user-not-found") {
          // Do not confirm whether the email is registered: the
          // confirmation is identical either way, and a reset email
          // is simply not sent for unknown addresses.
          setResetEmailSent(true);
        } else {
          setEmailError(getErrorMessage(error.code, true));
        }
      }
    }
  };

  const closeModal = async () => {
    setForgotPassword(false);
    setEmailError("");
    setResetEmailSent(false);
  };

  const googleConfigured = isGoogleSignInConfigured();
  const anyBusy = busyMethod !== null;

  return (
    <AuthPage title="Welcome back">
      <View style={authStyles.body}>
        {!serverConnected && (
          <AppText
            color="danger"
            variant="bodySmall"
            style={[
              authStyles.notice,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            Our servers are unreachable. You can still sign in; your profile
            will load when they recover.
          </AppText>
        )}
        <AuthField
          label="Email address"
          value={email}
          onChangeText={setEmail}
          error={emailError}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordInputRef.current?.focus()}
        />
        <AuthField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={handleLogin}
          inputRef={passwordInputRef}
        />
        {notice.length > 0 && (
          <AppText
            color="danger"
            variant="bodySmall"
            style={[
              authStyles.notice,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            {notice}
          </AppText>
        )}
        <View style={authStyles.actions}>
          <Button
            label={busyMethod === "email" ? "Signing in…" : "Sign in"}
            accessibilityLabel="Sign in with email and password"
            onPress={handleLogin}
            loading={busyMethod === "email"}
            disabled={anyBusy}
          />
          <Button
            variant="ghost"
            label="Forgot password?"
            accessibilityLabel="Recover password"
            onPress={() => setForgotPassword(true)}
          />
          <View
            style={[styles.divider, { borderColor: theme.colors.divider }]}
          />
          <Button
            variant="highlight"
            label={
              busyMethod === "google.com"
                ? "Connecting…"
                : "Continue with Google"
            }
            accessibilityLabel="Continue with Google"
            onPress={() => handleProviderSignIn("google.com")}
            disabled={anyBusy || !googleConfigured}
            loading={busyMethod === "google.com"}
          />
          {!googleConfigured && (
            <AppText
              color="textSecondary"
              variant="bodySmall"
              testID="google-signin-config-hint"
            >
              Google sign-in is unavailable in this build.
            </AppText>
          )}
          {appleAvailable && (
            <Button
              variant="highlight"
              label={
                busyMethod === "apple.com"
                  ? "Connecting…"
                  : "Continue with Apple"
              }
              accessibilityLabel="Continue with Apple"
              onPress={() => handleProviderSignIn("apple.com")}
              disabled={anyBusy}
              loading={busyMethod === "apple.com"}
            />
          )}
          <AppText align="center" color="textSecondary">
            New to Beer Passport?
          </AppText>
          <Button
            variant="ghost"
            label="Create an account"
            accessibilityLabel="Create an account"
            onPress={handleSignUp}
            disabled={anyBusy}
          />
        </View>
      </View>
      <Modal
        animationType="fade"
        transparent
        visible={forgotPassword}
        onRequestClose={closeModal}
      >
        <View style={[styles.scrim, { backgroundColor: theme.colors.overlay }]}>
          <View
            style={[
              styles.modalView,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <AppText variant="title" color="title" accessibilityRole="header">
              Reset your password
            </AppText>
            {resetEmailSent ? (
              <AppText color="success">
                If an account uses that email, a reset link is on its way.
              </AppText>
            ) : (
              <>
                <AuthField
                  label="Email address"
                  value={email}
                  onChangeText={setEmail}
                  error={emailError}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  returnKeyType="send"
                  onSubmitEditing={handleResetPassword}
                />
                <Button
                  label="Send reset link"
                  accessibilityLabel="Send password reset email"
                  onPress={handleResetPassword}
                />
              </>
            )}
            <Button
              variant="ghost"
              label="Close"
              accessibilityLabel="Close password recovery"
              onPress={closeModal}
            />
          </View>
        </View>
      </Modal>
    </AuthPage>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  divider: { borderTopWidth: StyleSheet.hairlineWidth, marginVertical: 6 },
  scrim: { flex: 1, justifyContent: "center", padding: 24 },
  modalView: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    padding: 24,
    borderRadius: 12,
    gap: 16,
  },
});
