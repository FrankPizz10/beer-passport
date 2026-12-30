import React, { useContext, useState } from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { CompleteProfileProps } from "../../app/navigationTypes";
import AuthContext, { checkUserExists } from "../../auth/AuthContext";
import { providerSignInFlow } from "../../auth/providersClient";
import { provisionProfileWithApi } from "../../auth/provisioningClient";
import { validateProfileFields } from "./onboardingValidation";
import { LoginArtwork } from "./LoginArtwork";
import { analytics } from "../../analytics";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { AuthField, AuthPage, authStyles } from "./AuthForm";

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
  const [formError, setFormError] = useState("");

  const validateInputs = () => {
    const message = validateProfileFields(username, age);
    setFormError(message);
    return message.length === 0;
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
      setFormError(
        "Your sign-in did not share an email address, which Beer Passport needs to finish your account. Please contact support.",
      );
      return;
    }
    setSubmitting(true);
    try {
      // Availability is advisory. Provisioning remains authoritative, including
      // recovery when an earlier successful response was lost.
      try {
        const availability = await checkUserExists(email, username);
        if (availability.exists && availability.type !== "email") {
          setFormError(
            "That username may already be in use. Checking your profile…",
          );
        }
      } catch {
        /* An unavailable pre-check must not block provisioning. */
      }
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
          setFormError(outcome.message);
          break;
      }
    } catch {
      setFormError("Could not finish your profile. Try again.");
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

  return (
    <AuthPage title="Complete your profile">
      <View style={authStyles.body}>
        {formError ? (
          <AppText color="danger" accessibilityRole="text">
            {formError}
          </AppText>
        ) : null}
        <AppText color="textSecondary" align="center">
          You are signed in{email ? ` as ${email}` : ""}. Add a username and
          confirm you are at least 21 to create your profile.
        </AppText>
        <AuthField
          label="Username"
          leading={<LoginArtwork name="lock" />}
          value={username}
          onChangeText={(text) => setUsername(text.replace(/\s/g, ""))}
          returnKeyType="next"
        />
        <AuthField
          label="Age"
          value={age}
          onChangeText={(text) => setAge(text.replace(/\s/g, ""))}
          keyboardType="number-pad"
          returnKeyType="done"
          onSubmitEditing={handleComplete}
        />
        <View style={authStyles.actions}>
          <Button
            label={submitting ? "Saving profile…" : "Complete profile"}
            accessibilityLabel="Complete profile"
            onPress={handleComplete}
            loading={submitting}
          />
          <Button
            variant="ghost"
            label="Sign out"
            accessibilityLabel="Sign out"
            onPress={handleSignOut}
            disabled={submitting}
          />
        </View>
      </View>
    </AuthPage>
  );
};

export default CompleteProfileScreen;
