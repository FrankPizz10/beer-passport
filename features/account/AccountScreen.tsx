import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { AppText } from "../../components/AppText";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ContextualBackButton } from "../../components/ContextualBackButton";
import { ScreenLayout } from "../../components/ScreenLayout";
import { ResponsiveControlRow } from "../../components/ResponsiveControlRow";
import { useTheme } from "../../theme/ThemeProvider";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateEmail,
  updatePassword,
} from "firebase/auth";
import DeleteAccountButton from "./DeleteAccountButton";
import { auth } from "../../auth/firebase";
import { useNavigation } from "@react-navigation/native";
import { AccountProps, EditProfileProps } from "../../app/navigationTypes";
import { ProfanityMatcher } from "../auth/CreateNewAccount";
import { getErrorMessage } from "../../shared/utils";
import { updateEmailInDB } from "../../api/legacyRequests";
import { checkUserExists } from "../../auth/AuthContext";
import { providerSignInFlow } from "../../auth/providersClient";

const AccountScreen = (props: AccountProps | EditProfileProps) => {
  const navigation = useNavigation<AccountProps["navigation"]>();
  const theme = useTheme();
  const [deleteAccount, setDeleteAccount] = useState(false);
  const [modalErrosMessage, setModalErrorMessage] = useState("");
  const [updateAccountInfo, setUpdateAccountInfo] = useState<{
    updateUsername: boolean;
    updateEmail: boolean;
    updatePassword: boolean;
  }>({ updateUsername: false, updateEmail: false, updatePassword: false });
  const [accountDetails, setAccountDetails] = useState<{
    email: string;
    username: string;
    oldPassword: string;
    password: string;
    confirmPassword: string;
  }>({
    email: "",
    username: "",
    oldPassword: "",
    password: "",
    confirmPassword: "",
  });
  const [successDetails, setSuccessDetails] = useState<{
    emailUpdated: boolean;
    passwordUpdated: boolean;
    usernameUpdated: boolean;
  }>({ emailUpdated: false, passwordUpdated: false, usernameUpdated: false });

  const handleLogout = () => {
    // P0.9: sign-out goes through the provider flow so a Google
    // session is cleared too (best-effort) before the Firebase
    // session ends. The auth observer then moves the session to
    // signedOut (and the query cache is cancelled + cleared) on its
    // own; there is no local user state to clear here (P0.4).
    providerSignInFlow
      .signOut()
      .then(() => {
        navigation.replace("Login");
      })
      .catch((error) => {
        console.log(error);
      });
  };

  const handleUpdateUsername = async () => {
    if (!auth.currentUser?.email) return;
    const existRes = await checkUserExists(
      auth.currentUser.email,
      accountDetails.username,
    );
    if (!existRes.exists) return;
    if (existRes.exists && existRes.type !== "email") {
      setModalErrorMessage("Username is already taken");
      return;
    }
    // Test Username for profanity
    if (ProfanityMatcher.hasMatch(accountDetails.username)) {
      setModalErrorMessage("Username contains profanity");
      return;
    }
    // Update username in app db
    closeModal();
    console.log("Updated Username!");
  };

  const handleUpdatePassword = () => {
    if (!auth.currentUser?.email) return;
    if (!validatePassword()) return;
    // UpdatePassword
    const oldCredential = EmailAuthProvider.credential(
      auth.currentUser.email,
      accountDetails.oldPassword,
    );
    reauthenticateWithCredential(auth.currentUser, oldCredential)
      .then(() => {
        if (!auth.currentUser?.email) return;
        updatePassword(auth.currentUser, accountDetails.password)
          .then(() => {
            if (!auth.currentUser?.email) return;
            const newCredential = EmailAuthProvider.credential(
              auth.currentUser.email,
              accountDetails.password,
            );
            reauthenticateWithCredential(auth.currentUser, newCredential)
              .then(() => {
                setSuccessDetails((prevSuccessState) => ({
                  ...prevSuccessState,
                  passwordUpdated: true,
                }));
                setUpdateAccountInfo((prevAccountState) => ({
                  ...prevAccountState,
                  updatePassword: false,
                }));
              })
              .catch((error) => {
                console.log(error);
                setModalErrorMessage(getErrorMessage(error.code, true));
              });
          })
          .catch((error) => {
            console.log(error);
            setModalErrorMessage(getErrorMessage(error.code, true));
          });
      })
      .catch((error) => {
        console.log(error);
        setModalErrorMessage(getErrorMessage(error.code, true));
      });
  };

  const validatePassword = () => {
    if (accountDetails.oldPassword.length < 1) {
      setModalErrorMessage("Please enter your current password");
      return false;
    }
    if (accountDetails.password.length < 1) {
      setModalErrorMessage("Please enter a password");
      return false;
    }
    if (accountDetails.confirmPassword.length < 1) {
      setModalErrorMessage("Please confirm your password");
      return false;
    }
    if (accountDetails.password !== accountDetails.confirmPassword) {
      setModalErrorMessage("Passwords do not match");
      return false;
    }
    return true;
  };

  const handleUpdateEmail = async () => {
    if (accountDetails.email.length < 1) {
      setModalErrorMessage("Please enter an email");
      return;
    }
    if (accountDetails.password.length < 1) {
      setModalErrorMessage("Please enter a password");
      return false;
    }
    if (!auth.currentUser?.email) return;
    const oldCredential = EmailAuthProvider.credential(
      auth.currentUser.email,
      accountDetails.password,
    );
    reauthenticateWithCredential(auth.currentUser, oldCredential)
      .then(() => {
        if (!auth.currentUser) return;
        updateEmail(auth.currentUser, accountDetails.email)
          .then(() => {
            if (!auth.currentUser) return;
            const newCredential = EmailAuthProvider.credential(
              accountDetails.email,
              accountDetails.password,
            );
            reauthenticateWithCredential(auth.currentUser, newCredential)
              .then(() => {
                updateEmailInDB(accountDetails.email)
                  .then(() => {
                    setSuccessDetails((prevSuccessState) => ({
                      ...prevSuccessState,
                      emailUpdated: true,
                    }));
                    setUpdateAccountInfo((prevAccountState) => ({
                      ...prevAccountState,
                      updateEmail: false,
                    }));
                  })
                  .catch(() => {
                    setModalErrorMessage("Internal Error");
                  });
              })
              .catch((error) => {
                setModalErrorMessage(getErrorMessage(error.code, true));
              });
          })
          .catch((error) => {
            setModalErrorMessage(getErrorMessage(error.code, true));
          });
      })
      .catch((error) => {
        console.log(error);
        setModalErrorMessage(getErrorMessage(error.code, true));
      });
  };

  const closeModal = async () => {
    setModalErrorMessage("");
    setUpdateAccountInfo({
      updateEmail: false,
      updateUsername: false,
      updatePassword: false,
    });
    setAccountDetails({
      username: "",
      email: "",
      oldPassword: "",
      password: "",
      confirmPassword: "",
    });
    setSuccessDetails({
      emailUpdated: false,
      passwordUpdated: false,
      usernameUpdated: false,
    });
  };

  return (
    <>
      <ScreenLayout
        edges={["top"]}
        containerStyle={{ backgroundColor: theme.colors.background }}
        contentContainerStyle={styles.content}
      >
        {props.route.name === "EditProfile" ? (
          <>
            <ContextualBackButton
              label="Profile"
              onPress={() => navigation.goBack()}
            />
            <AppText variant="display" color="title" accessibilityRole="header">
              Edit profile
            </AppText>
            <Card style={styles.settingsCard}>
              <ResponsiveControlRow>
                <View style={styles.settingCopy}>
                  <AppText weight="semibold">Username</AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    Your public profile name
                  </AppText>
                </View>
                <Button
                  label="Update"
                  variant="ghost"
                  accessibilityLabel="Update username"
                  onPress={() =>
                    setUpdateAccountInfo((s) => ({
                      ...s,
                      updateUsername: true,
                    }))
                  }
                />
              </ResponsiveControlRow>
            </Card>
          </>
        ) : (
          <>
            <ContextualBackButton
              label="Profile"
              onPress={() => navigation.goBack()}
            />
            <AppText
              variant="title"
              color="title"
              accessibilityRole="header"
              style={styles.heading}
            >
              Account settings
            </AppText>
            <AppText
              variant="bodySmall"
              color="textSecondary"
              style={styles.subtitle}
            >
              Manage your sign-in details and account access.
            </AppText>
            <AppText
              variant="bodySmall"
              color="textSecondary"
              weight="bold"
              style={styles.groupLabel}
            >
              SIGN-IN DETAILS
            </AppText>
            <Card style={styles.settingsCard}>
              <ResponsiveControlRow testID="account-email-setting-row">
                <View style={styles.settingCopy}>
                  <AppText weight="semibold">Email address</AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    Change the email used to sign in
                  </AppText>
                </View>
                <Button
                  label="Update"
                  variant="ghost"
                  accessibilityLabel="Update email address"
                  onPress={() =>
                    setUpdateAccountInfo((s) => ({ ...s, updateEmail: true }))
                  }
                />
              </ResponsiveControlRow>
              <View
                style={[
                  styles.divider,
                  { backgroundColor: theme.colors.divider },
                ]}
              />
              <ResponsiveControlRow testID="account-password-setting-row">
                <View style={styles.settingCopy}>
                  <AppText weight="semibold">Password</AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    Update your account password
                  </AppText>
                </View>
                <Button
                  label="Update"
                  variant="ghost"
                  accessibilityLabel="Update password"
                  onPress={() =>
                    setUpdateAccountInfo((s) => ({
                      ...s,
                      updatePassword: true,
                    }))
                  }
                />
              </ResponsiveControlRow>
            </Card>
            <AppText
              variant="bodySmall"
              color="textSecondary"
              weight="bold"
              style={styles.groupLabel}
            >
              SESSION
            </AppText>
            <Card style={styles.settingsCard}>
              <ResponsiveControlRow testID="account-session-setting-row">
                <View style={styles.settingCopy}>
                  <AppText weight="semibold">Sign out</AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    Sign out of this device
                  </AppText>
                </View>
                <Button
                  label="Sign out"
                  variant="highlight"
                  accessibilityLabel="Sign out of account"
                  onPress={handleLogout}
                />
              </ResponsiveControlRow>
            </Card>
            <AppText
              variant="bodySmall"
              color="textSecondary"
              weight="bold"
              style={styles.groupLabel}
            >
              DANGER ZONE
            </AppText>
            <Card style={styles.settingsCard}>
              {!deleteAccount ? (
                <ResponsiveControlRow testID="account-delete-setting-row">
                  <View style={styles.settingCopy}>
                    <AppText weight="semibold" color="danger">
                      Delete account
                    </AppText>
                    <AppText variant="bodySmall" color="textSecondary">
                      Permanently remove your account and data
                    </AppText>
                  </View>
                  <Button
                    label="Delete"
                    variant="danger"
                    accessibilityLabel="Delete account"
                    onPress={() => setDeleteAccount(true)}
                  />
                </ResponsiveControlRow>
              ) : (
                <View style={styles.deletePanel}>
                  <AppText weight="bold" color="danger">
                    Delete your account?
                  </AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    This action is permanent. You will be asked to verify your
                    identity before deletion.
                  </AppText>
                  <DeleteAccountButton navigation={navigation} />
                  <Button
                    label="Cancel"
                    variant="ghost"
                    accessibilityLabel="Cancel account deletion"
                    onPress={() => setDeleteAccount(false)}
                  />
                </View>
              )}
            </Card>
          </>
        )}
      </ScreenLayout>
      <Modal
        animationType="none"
        transparent
        visible={updateAccountInfo.updateEmail}
        onRequestClose={() =>
          setUpdateAccountInfo((prevAccountState) => ({
            ...prevAccountState,
            updateEmail: false,
          }))
        }
        id="EmailModal"
      >
        <KeyboardAvoidingView
          testID="email-dialog-keyboard"
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.colors.overlay },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            testID="email-dialog-scroll"
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
          >
            <View
              style={[
                styles.modalView,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.closeButton,
                  {
                    backgroundColor: theme.colors.highlight,
                    minWidth: theme.sizing.minTouchTarget,
                    minHeight: theme.sizing.minTouchTarget,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close email dialog"
                onPress={closeModal}
              >
                <Text
                  style={[
                    styles.closeButtonText,
                    { color: theme.colors.highlightText },
                  ]}
                >
                  x
                </Text>
              </TouchableOpacity>
              <TextInput
                accessibilityLabel="New email"
                placeholder="New Email"
                placeholderTextColor={theme.colors.inputPlaceholder}
                value={accountDetails.email}
                onChangeText={(text) =>
                  setAccountDetails((prevAccountDetails) => ({
                    ...prevAccountDetails,
                    email: text.replace(/\s/g, ""),
                  }))
                }
                style={[
                  styles.modalInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                maxFontSizeMultiplier={2}
              />
              <TextInput
                accessibilityLabel="Current password"
                placeholder="Current Password"
                placeholderTextColor={theme.colors.inputPlaceholder}
                value={accountDetails.password}
                onChangeText={(text) =>
                  setAccountDetails((prevAccountDetails) => ({
                    ...prevAccountDetails,
                    password: text,
                  }))
                }
                style={[
                  styles.modalInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                secureTextEntry
                maxFontSizeMultiplier={2}
              />
              {modalErrosMessage.length > 0 && (
                <Text
                  style={[
                    styles.modalErrorMessage,
                    { color: theme.colors.danger },
                  ]}
                >
                  {modalErrosMessage}
                </Text>
              )}
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  { backgroundColor: theme.colors.highlight },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Update email address"
                onPress={handleUpdateEmail}
              >
                <Text
                  style={[
                    styles.modalButtonText,
                    { color: theme.colors.highlightText },
                  ]}
                  maxFontSizeMultiplier={2}
                >
                  Update Email
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        animationType="none"
        transparent
        visible={updateAccountInfo.updateUsername}
        onRequestClose={() =>
          setUpdateAccountInfo((prevAccountState) => ({
            ...prevAccountState,
            updateUsername: false,
          }))
        }
        id="UsernameModal"
      >
        <KeyboardAvoidingView
          testID="username-dialog-keyboard"
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.colors.overlay },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            testID="username-dialog-scroll"
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
          >
            <View
              style={[
                styles.modalView,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.closeButton,
                  {
                    backgroundColor: theme.colors.highlight,
                    minWidth: theme.sizing.minTouchTarget,
                    minHeight: theme.sizing.minTouchTarget,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close username dialog"
                onPress={closeModal}
              >
                <Text
                  style={[
                    styles.closeButtonText,
                    { color: theme.colors.highlightText },
                  ]}
                >
                  x
                </Text>
              </TouchableOpacity>
              <TextInput
                accessibilityLabel="Username"
                placeholder="Username"
                placeholderTextColor={theme.colors.inputPlaceholder}
                value={accountDetails.username}
                onChangeText={(text) =>
                  setAccountDetails((prevAccountDetails) => ({
                    ...prevAccountDetails,
                    username: text.replace(/\s/g, ""),
                  }))
                }
                style={[
                  styles.modalInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                maxFontSizeMultiplier={2}
              />
              {modalErrosMessage.length > 0 && (
                <Text
                  style={[
                    styles.modalErrorMessage,
                    { color: theme.colors.danger },
                  ]}
                >
                  {modalErrosMessage}
                </Text>
              )}
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  { backgroundColor: theme.colors.highlight },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Update username"
                onPress={handleUpdateUsername}
              >
                <Text
                  style={[
                    styles.modalButtonText,
                    { color: theme.colors.highlightText },
                  ]}
                  maxFontSizeMultiplier={2}
                >
                  Update Username
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        animationType="none"
        transparent
        visible={updateAccountInfo.updatePassword}
        onRequestClose={() =>
          setUpdateAccountInfo((prevAccountState) => ({
            ...prevAccountState,
            updatePassword: false,
          }))
        }
        id="PasswordModal"
      >
        <KeyboardAvoidingView
          testID="password-dialog-keyboard"
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.colors.overlay },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            testID="password-dialog-scroll"
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
          >
            <View
              style={[
                styles.modalView,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.closeButton,
                  {
                    backgroundColor: theme.colors.highlight,
                    minWidth: theme.sizing.minTouchTarget,
                    minHeight: theme.sizing.minTouchTarget,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close password dialog"
                onPress={closeModal}
              >
                <Text
                  style={[
                    styles.closeButtonText,
                    { color: theme.colors.highlightText },
                  ]}
                >
                  x
                </Text>
              </TouchableOpacity>
              <TextInput
                accessibilityLabel="Old password"
                placeholder="Old Password"
                placeholderTextColor={theme.colors.inputPlaceholder}
                value={accountDetails.oldPassword}
                onChangeText={(text) =>
                  setAccountDetails((prevAccountDetails) => ({
                    ...prevAccountDetails,
                    oldPassword: text,
                  }))
                }
                style={[
                  styles.modalInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                secureTextEntry
                maxFontSizeMultiplier={2}
              />
              <TextInput
                accessibilityLabel="New password"
                placeholder="New Password"
                placeholderTextColor={theme.colors.inputPlaceholder}
                value={accountDetails.password}
                onChangeText={(text) =>
                  setAccountDetails((prevAccountDetails) => ({
                    ...prevAccountDetails,
                    password: text,
                  }))
                }
                style={[
                  styles.modalInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                secureTextEntry
                maxFontSizeMultiplier={2}
              />
              <TextInput
                accessibilityLabel="Confirm password"
                placeholder="Confirm Password"
                placeholderTextColor={theme.colors.inputPlaceholder}
                value={accountDetails.confirmPassword}
                onChangeText={(text) =>
                  setAccountDetails((prevAccountDetails) => ({
                    ...prevAccountDetails,
                    confirmPassword: text,
                  }))
                }
                style={[
                  styles.modalInput,
                  {
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.inputBorder,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                secureTextEntry
                maxFontSizeMultiplier={2}
              />
              {modalErrosMessage.length > 0 && (
                <Text
                  style={[
                    styles.modalErrorMessage,
                    { color: theme.colors.danger },
                  ]}
                >
                  {modalErrosMessage}
                </Text>
              )}
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  { backgroundColor: theme.colors.highlight },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Update password"
                onPress={handleUpdatePassword}
              >
                <Text
                  style={[
                    styles.modalButtonText,
                    { color: theme.colors.highlightText },
                  ]}
                  maxFontSizeMultiplier={2}
                >
                  Update Password
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        animationType="none"
        transparent
        visible={successDetails.emailUpdated || successDetails.passwordUpdated}
        onRequestClose={() => closeModal()}
        id="SuccessModal"
      >
        <View
          style={[
            styles.centeredView,
            { backgroundColor: theme.colors.overlay },
          ]}
        >
          <View
            style={[
              styles.modalView,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.closeButton,
                {
                  backgroundColor: theme.colors.highlight,
                  minWidth: theme.sizing.minTouchTarget,
                  minHeight: theme.sizing.minTouchTarget,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Close confirmation dialog"
              onPress={closeModal}
            >
              <Text
                style={[
                  styles.closeButtonText,
                  { color: theme.colors.highlightText },
                ]}
              >
                x
              </Text>
            </TouchableOpacity>
            {successDetails.emailUpdated && (
              <Text
                style={[
                  styles.confirmationMessage,
                  { color: theme.colors.textPrimary },
                ]}
              >
                Email Updated!
              </Text>
            )}
            {successDetails.passwordUpdated && (
              <Text
                style={[
                  styles.confirmationMessage,
                  { color: theme.colors.textPrimary },
                ]}
              >
                Password Updated!
              </Text>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
};

export default AccountScreen;

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  heading: { marginTop: 12 },
  subtitle: { marginTop: 4, marginBottom: 20 },
  groupLabel: { marginBottom: 8, marginTop: 12, letterSpacing: 1 },
  settingsCard: { width: "100%", marginBottom: 4 },
  settingCopy: { flex: 1, gap: 2 },
  divider: { height: StyleSheet.hairlineWidth },
  deletePanel: { gap: 12, alignItems: "flex-start" },
  centeredView: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  modalOverlay: { flex: 1 },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  modalView: {
    width: "100%",
    maxWidth: 440,
    borderRadius: 15,
    padding: 24,
    alignItems: "stretch",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  closeButton: {
    alignSelf: "flex-end",
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  closeButtonText: {
    fontSize: Dimensions.get("window").width / 25,
  },
  modalInput: {
    width: "100%",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginVertical: 6,
  },
  modalButton: {
    width: "100%",
    minHeight: 48,
    padding: 10,
    marginVertical: 8,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  modalButtonText: {
    fontSize: Dimensions.get("window").width / 22,
    fontWeight: "bold",
  },
  modalErrorMessage: {},
  confirmationMessage: {
    fontSize: Dimensions.get("window").width / 18,
    padding: 15,
  },
});
