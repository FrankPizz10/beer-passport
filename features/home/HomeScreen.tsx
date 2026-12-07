import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  Dimensions,
  Modal,
} from "react-native";
import { auth } from "../../auth/firebase";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { HomeProps } from "../../app/navigationTypes";
import { User } from "../../types/models";
import { config } from "../../Constants/env";
import {
  BackgroundColor,
  MainButtonColor,
  MainHighlightColor,
  TitleColor,
} from "../../theme/colors";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import { isUser } from "../../shared/utils";
import { sendEmailVerification } from "firebase/auth";

export const getUser = async (): Promise<User | undefined> => {
  try {
    const url = `${config.apiUrl}/api/userbyuid`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        Authorization: "Bearer " + token,
      },
    });
    const cur_user = await response.json();
    if (!isUser(cur_user)) {
      return undefined;
    }
    return cur_user;
  } catch (error) {
    console.log("GetUserError", error);
  }
};

async function registerForPushNotificationsAsync() {
  if (!Device.isDevice) {
    return;
  }

  const Notifications = await import("expo-notifications");
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") {
      return;
    }
  }
  const token = (
    await Notifications.getExpoPushTokenAsync({
      projectId: config.expoProjectId,
    })
  ).data;
  return token;
}

const sendPushTokenToServer = async (notificationToken: string) => {
  try {
    const url = `${config.apiUrl}/api/notification-token`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ pushToken: notificationToken }),
    });
    await response.json();
  } catch (error) {
    console.log("SendPushTokenToServerError", error);
  }
};

const HomeScreen = (props: HomeProps) => {
  const [user, setUser] = useState({} as User | undefined);
  const navigation = useNavigation<(typeof props)["navigation"]>();
  const [badgeCount, setBadgeCount] = useState(0);
  const [likedCount, setLikedCount] = useState(0);
  const [triedCount, setTriedCount] = useState(0);
  // Initialized from the current Firebase user: a user whose email is
  // already verified never sees the verification modal. (Previously
  // an effect set this synchronously on mount, which the
  // react-hooks/set-state-in-effect rule flags; the lazy initializer
  // reads the same value at the same moment, so behavior is
  // unchanged — and the modal no longer renders for one frame first.)
  const [emailVerified, setEmailVerified] = useState(
    () => auth.currentUser?.emailVerified ?? false,
  );
  const [emailSent, setEmailSent] = useState(false);

  const handleCollectionsScreen = () => {
    navigation.navigate("AllCollections");
  };

  useEffect(() => {
    const getUserData = async () => {
      const cur_user = await getUser();
      setUser(cur_user);
    };
    getUserData();
    registerForPushNotificationsAsync()
      .then((token) => {
        if (token) sendPushTokenToServer(token);
      })
      .catch((error) => console.error("Error obtaining push token:", error));
  }, []);

  useFocusEffect(() => {
    const getBadgeCount = async () => {
      try {
        const url = `${config.apiUrl}/api/userbadges/completedcount`;
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(url, {
          headers: {
            Authorization: "Bearer " + token,
          },
        });
        const { badgeCount } = await response.json();
        setBadgeCount(badgeCount);
      } catch (error) {
        console.log("GetBadgeCountError", error);
      }
    };
    getBadgeCount();
    const getLikedAndTriedBeersCount = async () => {
      try {
        const url = `${config.apiUrl}/api/userbeers/count`;
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(url, {
          headers: {
            Authorization: "Bearer " + token,
          },
        });
        const { likedBeersCount, triedBeersCount } = await response.json();
        setLikedCount(likedBeersCount);
        setTriedCount(triedBeersCount);
      } catch (error) {
        console.log("GetLikedAndTriedBeersCountError", error);
      }
    };
    getLikedAndTriedBeersCount();
  });

  const handleVerifyEmail = async () => {
    if (auth.currentUser) {
      sendEmailVerification(auth.currentUser);
      setEmailSent(true);
    }
  };

  const closeModal = () => {
    setEmailVerified(true);
  };

  return (
    <>
      <SafeAreaView style={styles.root}>
        <View style={styles.titleContainer}>
          <Text style={styles.welcome} maxFontSizeMultiplier={1.1}>
            Welcome {user?.user_name}
          </Text>
        </View>
        <View style={styles.iconContainer}>
          <Ionicons name="beer-outline" size={80} color="gold" />
        </View>
        <View style={styles.userDetailsContainer}>
          <Text style={styles.userDetails} maxFontSizeMultiplier={1.2}>
            You have completed {badgeCount}{" "}
            {badgeCount === 1 ? "badge" : "badges"}!
          </Text>
          <Text style={styles.userDetails} maxFontSizeMultiplier={1.2}>
            You have tried {triedCount} {triedCount === 1 ? "beer" : "beers"}!
          </Text>
          <Text style={styles.userDetails} maxFontSizeMultiplier={1.2}>
            You have liked {likedCount} {likedCount === 1 ? "beer" : "beers"}!
          </Text>
        </View>
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            onPress={handleCollectionsScreen}
            style={styles.button}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
              Collections
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              navigation.navigate("YourBadges");
            }}
            style={styles.button}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>
              My Badges
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      {!emailVerified && (
        <Modal
          animationType="none"
          transparent
          visible={!emailVerified}
          onRequestClose={closeModal}
        >
          {!emailSent ? (
            <View style={styles.centeredView}>
              <View style={styles.modalView}>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={closeModal}
                >
                  <Text style={styles.closeButtonText}>x</Text>
                </TouchableOpacity>
                <Text style={styles.modalMessage}>
                  Please verify your email to help with account recovery.
                </Text>
                <TouchableOpacity
                  style={styles.modalButton}
                  onPress={handleVerifyEmail}
                >
                  <Text style={styles.modalButtonText}>Verify Email</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.centeredView}>
              <View style={styles.modalView}>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={closeModal}
                >
                  <Text style={styles.closeButtonText}>x</Text>
                </TouchableOpacity>
                <Text style={styles.confirmationMessage}>Email Sent!</Text>
              </View>
            </View>
          )}
        </Modal>
      )}
    </>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BackgroundColor,
    alignItems: "center",
  },
  titleContainer: {
    width: Dimensions.get("window").width,
    alignItems: "center",
    marginTop: 15,
    padding: 15,
  },
  welcome: {
    fontSize: Dimensions.get("window").width / 10,
    fontWeight: "bold",
    textAlign: "center",
    color: TitleColor,
    paddingTop: 10,
  },
  userDetailsContainer: {
    alignItems: "center",
    padding: 15,
  },
  userDetails: {
    fontSize: Dimensions.get("window").width / 20,
    fontWeight: "bold",
    textAlign: "center",
    color: "black",
    paddingTop: 10,
  },
  iconContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  buttonContainer: {
    flex: 1,
    alignItems: "center",
    marginBottom: 20,
  },
  button: {
    backgroundColor: MainButtonColor,
    color: "white",
    height: Dimensions.get("window").height / 12,
    padding: 10,
    margin: 10,
    width: Dimensions.get("window").width - 80,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "black",
    fontSize: Dimensions.get("window").width / 18,
    fontWeight: "bold",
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
  confirmationMessage: {
    fontSize: Dimensions.get("window").width / 18,
    padding: 15,
  },
  modalMessage: {
    fontSize: Dimensions.get("window").width / 20,
    padding: 15,
  },
});
