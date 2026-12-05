import React, { useContext, useEffect, useState } from "react";
import { CreateAccountProps } from "../../app/navigationTypes";
import { useNavigation } from "@react-navigation/native";
import { createUserWithEmailAndPassword } from "firebase/auth";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Keyboard,
  Dimensions,
} from "react-native";
import { auth } from "../../auth/firebase";
import { getErrorMessage } from "../../shared/utils";
import { MainHighlightColor } from "../../theme/colors";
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

  const navigation = useNavigation<(typeof props)["navigation"]>();

  const authContext = useContext(AuthContext);

  // Ensure that authContext is defined
  if (!authContext) {
    throw new Error("useContext must be used within an AuthProvider");
  }

  const { setCreateUser, setServerConnected, refreshProfile } = authContext;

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
    if (email.length < 1) {
      alert("Please enter an email");
      return false;
    }
    const ageInt = parseInt(age);
    if (isNaN(ageInt)) {
      alert("Enter a valid Age");
      return false;
    }
    if (ageInt < 21) {
      alert("Must be at least 21 years old");
      return false;
    }
    if (username.length < 1) {
      alert("Please enter a username");
      return false;
    }
    if (username.length > 16) {
      alert("Username cannot be longer than 16 characters");
      return false;
    }
    if (ProfanityMatcher.hasMatch(username)) {
      alert("Username contains profanity");
      return false;
    }
    if (password.length < 1) {
      alert("Please enter a password");
      return false;
    }
    if (confirmPassword.length < 1) {
      alert("Please confirm your password");
      return false;
    }
    if (confirmPassword !== password) {
      alert("Passwords do not match");
      return false;
    }
    return true;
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
            alert("Email already exists");
          } else {
            alert("Username already exists");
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
        navigation.replace("BottomTabNavigator");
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
      alert(
        `${outcome.message} Your account was created — finish setting it up to continue.`,
      );
      navigation.replace("CompleteProfile");
    } catch (error: any) {
      const errorCode = error.code;
      console.log(error);
      alert(getErrorMessage(errorCode, reachable));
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
            navigation.replace("BottomTabNavigator");
          }
          break;
        case "cancelled":
          break;
        case "linkingRequired":
          // The email already has an account: the user signs in with
          // the existing method on the login screen, and the pending
          // credential links there.
          alert(outcome.message);
          navigation.replace("Login");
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

  const dismissKeyboard = () => {
    Keyboard.dismiss();
  };

  return (
    <TouchableWithoutFeedback onPress={dismissKeyboard}>
      <KeyboardAvoidingView style={styles.container} behavior="padding">
        <Text style={styles.title} maxFontSizeMultiplier={1.2}>
          Create Account
        </Text>
        <View style={styles.inputContainer}>
          <TextInput
            placeholder="Email"
            placeholderTextColor="gray"
            value={email}
            onChangeText={(text) => setEmail(text.replace(/\s/g, ""))}
            style={styles.input}
            maxFontSizeMultiplier={1.2}
          />
          <TextInput
            placeholder="Age"
            placeholderTextColor="gray"
            keyboardType="numeric"
            value={age}
            onChangeText={(text) => setAge(text.replace(/\s/g, ""))}
            style={styles.input}
            maxFontSizeMultiplier={1.2}
          />
          <TextInput
            placeholder="Username"
            placeholderTextColor="gray"
            value={username}
            onChangeText={(text) => setUsername(text.replace(/\s/g, ""))}
            style={styles.input}
            maxFontSizeMultiplier={1.2}
          />
          <TextInput
            placeholder="Password"
            placeholderTextColor="gray"
            value={password}
            onChangeText={(text) => setPassword(text)}
            style={styles.input}
            secureTextEntry
            maxFontSizeMultiplier={1.2}
          />
          <TextInput
            placeholder="Confirm Password"
            placeholderTextColor="gray"
            value={confirmPassword}
            onChangeText={(text) => setConfirmPassword(text)}
            style={styles.input}
            secureTextEntry
            maxFontSizeMultiplier={1.2}
          />
        </View>
        <TouchableOpacity
          onPress={handleSignUp}
          style={styles.button}
          disabled={busyMethod !== null}
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
            {busyMethod === "email" ? "Please wait…" : "Register"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => handleProviderSignIn("google.com")}
          style={styles.button}
          disabled={busyMethod !== null || !isGoogleSignInConfigured()}
          accessibilityState={{
            disabled: busyMethod !== null || !isGoogleSignInConfigured(),
            busy: busyMethod === "google.com",
          }}
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
            {busyMethod === "google.com"
              ? "Please wait…"
              : "Sign up with Google"}
          </Text>
        </TouchableOpacity>
        {appleAvailable && (
          <TouchableOpacity
            onPress={() => handleProviderSignIn("apple.com")}
            style={styles.button}
            disabled={busyMethod !== null}
            accessibilityState={{
              disabled: busyMethod !== null,
              busy: busyMethod === "apple.com",
            }}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
              {busyMethod === "apple.com"
                ? "Please wait…"
                : "Sign up with Apple"}
            </Text>
          </TouchableOpacity>
        )}
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
};

export default CreateNewAccount;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: Dimensions.get("window").width / 10,
    fontWeight: "bold",
    marginBottom: 20,
  },
  inputContainer: {
    width: Dimensions.get("window").width - 80,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "black",
    padding: 10,
    marginBottom: 20,
  },
  input: {
    height: Dimensions.get("window").height / 18,
    margin: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "black",
    padding: 10,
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
});
