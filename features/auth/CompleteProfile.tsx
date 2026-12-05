import React, { useContext, useState } from "react";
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
import { useNavigation } from "@react-navigation/native";
import { CompleteProfileProps } from "../../app/navigationTypes";
import AuthContext from "../../auth/AuthContext";
import { providerSignInFlow } from "../../auth/providersClient";
import { provisionProfileWithApi } from "../../auth/provisioningClient";
import { MainHighlightColor } from "../../theme/colors";
import { ProfanityMatcher } from "./CreateNewAccount";
import { analytics } from "../../analytics";

/**
 * Profile completion (P0.9).
 *
 * The destination for a signed-in identity that has no backend
 * profile yet — the state the profile loader reports as `missing`.
 * It is reached from exactly three places, all the same situation:
 *
 * - a first social (Google/Apple) sign-in, which creates the
 *   Firebase identity but cannot supply the profile fields the
 *   backend requires (user_name, age);
 * - an email sign-up whose profile step was interrupted after the
 *   identity was created (the identity is kept, never rolled back —
 *   see `auth/provisioning.ts`);
 * - a later sign-in by such an account (cold start lands here via
 *   the login screen's profile routing).
 *
 * Submitting provisions the profile through the recoverable,
 * idempotent provisioning flow; success reloads the profile and
 * enters the app. The email shown (and sent) is the identity's own
 * email from Firebase — for Apple accounts that may be a private
 * relay address, which the backend treats as an ordinary email.
 */
const CompleteProfileScreen = (props: CompleteProfileProps) => {
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const authContext = useContext(AuthContext);

  if (!authContext) {
    throw new Error("useContext must be used within an AuthProvider");
  }

  const { user, refreshProfile } = authContext;

  const pending = providerSignInFlow.getPendingProvisioning();
  const email = user?.email ?? pending?.email ?? "";

  const [username, setUsername] = useState(pending?.userName ?? "");
  const [age, setAge] = useState(pending?.age ?? "");
  const [submitting, setSubmitting] = useState(false);

  const validateInputs = () => {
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
    return true;
  };

  const handleComplete = async () => {
    if (submitting) return;
    if (!user) {
      alert("You are not signed in. Please sign in again.");
      navigation.replace("Login");
      return;
    }
    if (!validateInputs()) return;
    if (email.length < 1) {
      // The profile contract requires an email and the identity has
      // none to send (a provider account that withheld it). There is
      // no client-side fix; say so plainly instead of guessing.
      alert(
        "Your sign-in did not share an email address, which Beer Passport needs to finish your account. Please contact support.",
      );
      return;
    }
    setSubmitting(true);
    try {
      const outcome = await provisionProfileWithApi({
        uid: user.uid,
        email,
        userName: username,
        age: parseInt(age),
      });
      switch (outcome.status) {
        case "created":
        case "alreadyExisted":
          // P0.11: the profile now exists — completion succeeded.
          // Conflict/rejected/failed outcomes log nothing.
          analytics.log("profile_completed");
          await providerSignInFlow.clearPendingProvisioning();
          // Force a fresh profile load even though the loader's
          // current state for this UID is `missing` (a plain retry
          // is a no-op outside the error state): the profile now
          // exists, and the app routes on the loaded state.
          refreshProfile();
          navigation.replace("BottomTabNavigator");
          break;
        case "conflict":
        case "rejected":
        case "failed":
          // Stay on the form: conflict/rejected need different
          // values, failed needs a retry — all are recoverable here,
          // and the identity is untouched either way.
          alert(outcome.message);
          break;
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await providerSignInFlow.signOut().catch(() => {
      // The session observer handles the signed-out transition; a
      // provider sign-out failure must not trap the user here.
    });
    navigation.replace("Login");
  };

  const dismissKeyboard = () => {
    Keyboard.dismiss();
  };

  return (
    <TouchableWithoutFeedback onPress={dismissKeyboard}>
      <KeyboardAvoidingView style={styles.container} behavior="padding">
        <Text style={styles.title} maxFontSizeMultiplier={1.2}>
          Finish Your Account
        </Text>
        <Text style={styles.explanation} maxFontSizeMultiplier={1.2}>
          You are signed in{email ? ` as ${email}` : ""}. Beer Passport still
          needs a username and your age to create your profile.
        </Text>
        <View style={styles.inputContainer}>
          <TextInput
            placeholder="Username"
            placeholderTextColor="gray"
            value={username}
            onChangeText={(text) => setUsername(text.replace(/\s/g, ""))}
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
        </View>
        <TouchableOpacity
          onPress={handleComplete}
          style={styles.button}
          disabled={submitting}
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
            {submitting ? "Please wait…" : "Complete Sign Up"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleSignOut}>
          <Text style={styles.signOut} maxFontSizeMultiplier={1.2}>
            Sign out
          </Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
};

export default CompleteProfileScreen;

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
    textAlign: "center",
  },
  explanation: {
    fontSize: Dimensions.get("window").width / 24,
    marginBottom: 20,
    paddingHorizontal: 40,
    textAlign: "center",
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
  signOut: {
    marginTop: 20,
    fontSize: Dimensions.get("window").width / 22,
  },
});
