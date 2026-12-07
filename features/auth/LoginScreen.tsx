import React, { useContext, useEffect, useState } from "react";
import {
  StyleSheet,
  TextInput,
  Text,
  View,
  KeyboardAvoidingView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Keyboard,
  Dimensions,
  Modal,
} from "react-native";
import { auth } from "../../auth/firebase";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { useNavigation } from "@react-navigation/native";
import { LoginProps } from "../../app/navigationTypes";
import { BackgroundColor, MainHighlightColor } from "../../theme/colors";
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
  const navigation = useNavigation<(typeof props)["navigation"]>();

  const dismissKeyboard = () => {
    Keyboard.dismiss();
  };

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
    if (profile.status === "missing") {
      navigation.replace("CompleteProfile");
    } else if (profile.status === "loaded" || profile.status === "error") {
      navigation.replace("BottomTabNavigator");
    }
  }, [user, profile.status, navigation]);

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
      alert(getErrorMessage(errorCode, serverConnected));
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
          alert(outcome.message);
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
    <>
      <TouchableWithoutFeedback onPress={dismissKeyboard}>
        <KeyboardAvoidingView style={styles.root} behavior="padding">
          <View style={styles.title}>
            <Text style={styles.title} maxFontSizeMultiplier={1.2}>
              Login
            </Text>
          </View>
          {!serverConnected && (
            <Text style={styles.connectionWarning} maxFontSizeMultiplier={1.2}>
              Our servers are unreachable right now. You can still sign in; your
              profile will load when they recover.
            </Text>
          )}
          <View style={styles.inputContainer}>
            <TextInput
              placeholder="Email"
              placeholderTextColor="gray"
              value={email}
              onChangeText={(text) => setEmail(text)}
              style={styles.input}
              maxFontSizeMultiplier={1.2}
            />
            <TextInput
              placeholder="Password"
              placeholderTextColor="gray"
              value={password}
              onChangeText={(text) => setPassword(text)}
              style={styles.input}
              maxFontSizeMultiplier={1.2}
              secureTextEntry
            />
          </View>
          {notice.length > 0 && (
            <Text style={styles.notice} maxFontSizeMultiplier={1.2}>
              {notice}
            </Text>
          )}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              onPress={handleLogin}
              style={styles.button}
              disabled={anyBusy}
            >
              <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                {busyMethod === "email" ? "Please wait…" : "Login"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleProviderSignIn("google.com")}
              style={styles.button}
              disabled={anyBusy || !googleConfigured}
              accessibilityState={{
                disabled: anyBusy || !googleConfigured,
                busy: busyMethod === "google.com",
              }}
            >
              <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                {busyMethod === "google.com"
                  ? "Please wait…"
                  : "Continue with Google"}
              </Text>
            </TouchableOpacity>
            {!googleConfigured && (
              <Text
                style={styles.notice}
                maxFontSizeMultiplier={1.2}
                testID="google-signin-config-hint"
              >
                Google sign-in is unavailable in this build. Set
                EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in the local .env and restart
                Metro.
              </Text>
            )}
            {appleAvailable && (
              <TouchableOpacity
                onPress={() => handleProviderSignIn("apple.com")}
                style={styles.button}
                disabled={anyBusy}
                accessibilityState={{
                  disabled: anyBusy,
                  busy: busyMethod === "apple.com",
                }}
              >
                <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                  {busyMethod === "apple.com"
                    ? "Please wait…"
                    : "Continue with Apple"}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={handleSignUp}
              style={styles.button}
              disabled={anyBusy}
            >
              <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
                Register
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setForgotPassword(true)}>
              <Text maxFontSizeMultiplier={1.2} style={styles.forgotPassword}>
                Forgot Password?
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
      <Modal
        animationType="none"
        transparent
        visible={forgotPassword}
        onRequestClose={() => setForgotPassword(false)}
      >
        {!resetEmailSent && (
          <View style={styles.centeredView}>
            <View style={styles.modalView}>
              <TouchableOpacity style={styles.closeButton} onPress={closeModal}>
                <Text style={styles.closeButtonText}>x</Text>
              </TouchableOpacity>
              <TextInput
                placeholder="Email"
                placeholderTextColor="gray"
                value={email}
                onChangeText={(text) => setEmail(text)}
                style={styles.modalInput}
                maxFontSizeMultiplier={1.2}
              />
              {emailError.length > 0 && (
                <Text style={styles.modalErrorMessage}>{emailError}</Text>
              )}
              <TouchableOpacity
                style={styles.modalButton}
                onPress={handleResetPassword}
              >
                <Text style={styles.modalButtonText}>Reset Password</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        {resetEmailSent && (
          <View style={styles.centeredView}>
            <View style={styles.modalView}>
              <TouchableOpacity style={styles.closeButton} onPress={closeModal}>
                <Text style={styles.closeButtonText}>x</Text>
              </TouchableOpacity>
              <Text style={styles.confirmationMessage}>Email Sent!</Text>
            </View>
          </View>
        )}
      </Modal>
    </>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BackgroundColor,
    alignItems: "center",
    alignContent: "center",
    justifyContent: "center",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "white",
    borderWidth: 6,
  },
  title: {
    fontWeight: "bold",
    justifyContent: "center",
    alignItems: "center",
    fontSize: Dimensions.get("window").width / 10,
    padding: 10,
    textAlign: "center",
  },
  inputContainer: {
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "black",
    padding: 10,
    width: Dimensions.get("window").width - 80,
  },
  input: {
    height: 40,
    margin: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "black",
    padding: 10,
  },
  buttonContainer: {
    marginTop: 25,
  },
  button: {
    backgroundColor: MainHighlightColor,
    color: "white",
    padding: 10,
    margin: 10,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "white",
    fontSize: Dimensions.get("window").width / 18,
    fontWeight: "bold",
  },
  failed: {
    flex: 1,
    backgroundColor: "white",
    alignItems: "center",
    alignContent: "center",
    justifyContent: "center",
  },
  connectionWarning: {
    color: "red",
    fontSize: Dimensions.get("window").width / 24,
    marginBottom: 10,
    paddingHorizontal: 40,
    textAlign: "center",
  },
  notice: {
    fontSize: Dimensions.get("window").width / 24,
    marginTop: 15,
    paddingHorizontal: 40,
    textAlign: "center",
  },
  forgotPassword: {
    marginTop: 20,
    fontSize: Dimensions.get("window").width / 22,
  },
  centeredView: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  modalView: {
    margin: 20,
    backgroundColor: "white",
    borderRadius: 15,
    padding: 30,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  closeButton: {
    position: "absolute",
    top: Dimensions.get("window").height / 100,
    right: Dimensions.get("window").width / 50,
    width: Dimensions.get("window").width / 12,
    height: Dimensions.get("window").width / 12,
    borderRadius: 20,
    backgroundColor: "gray",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  closeButtonText: {
    fontSize: Dimensions.get("window").width / 25,
    color: "white",
  },
  modalInput: {
    width: Dimensions.get("window").width / 2,
    height: Dimensions.get("window").height / 20,
    borderColor: "gray",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    margin: 10,
  },
  modalButton: {
    backgroundColor: MainHighlightColor,
    color: "white",
    padding: 10,
    margin: 10,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  modalButtonText: {
    fontSize: Dimensions.get("window").width / 22,
    color: "white",
    fontWeight: "bold",
  },
  modalErrorMessage: {
    color: "red",
  },
  confirmationMessage: {
    fontSize: Dimensions.get("window").width / 18,
    padding: 15,
  },
});
