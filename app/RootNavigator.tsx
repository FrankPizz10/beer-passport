/**
 * Root navigation (extracted from App.tsx in P0.8).
 *
 * Owns authentication routes, the UID-scoped tab shell, and shared headers.
 * Authenticated route registration lives in the tab shell; link destinations
 * in deepLinks/routes.ts must remain consistent with those screen names.
 *
 * Rendered inside `AppProviders` (app/AppProviders.tsx), which
 * supplies the NavigationContainer, the version gate, the auth
 * provider, and the deep-link delivery sink.
 */
import React, { useContext, useEffect } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Device from "expo-device";
import { AntDesign } from "@expo/vector-icons";
import {
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MainHighlightColor } from "../theme/colors";
import { useTheme } from "../theme/ThemeProvider";
import type { RootStackParamList } from "./navigationTypes";
import LoginScreen from "../features/auth/LoginScreen";
import CompleteProfileScreen from "../features/auth/CompleteProfile";
import CreatNewAccount from "../features/auth/CreateNewAccount";
import { BottomTabNavigator } from "../features/home/BottomTabNavigator";
import AuthContext from "../auth/AuthContext";
import { deepLinkCoordinator } from "../deepLinks/coordinator";

if (Device.isDevice && Platform.OS !== "web") {
  void import("expo-notifications").then((Notifications) => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        // SDK 58: shouldShowAlert was replaced by shouldShowBanner/shouldShowList.
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  });
}

const CustomHeader = () => {
  const screenHeight = Dimensions.get("window").height;
  const headerHeight = screenHeight * 0.155;
  return (
    <SafeAreaView style={{ ...styles.headerContainer, height: headerHeight }}>
      <Text style={styles.headerTitle}>BEER PASSPORT</Text>
    </SafeAreaView>
  );
};

const CustomHeaderWithBack = ({ onBack }: { onBack: () => void }) => {
  const theme = useTheme();
  const screenWidth = Dimensions.get("window").width;
  const screenHeight = Dimensions.get("window").height;
  const headerHeight = screenHeight * 0.15;
  const backButtonPositionTop = headerHeight * 0.5;
  const backButtonPositionLeft = screenWidth * 0.03;
  return (
    <SafeAreaView style={{ ...styles.headerContainer, height: headerHeight }}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={onBack}
        style={{
          position: "absolute",
          left: backButtonPositionLeft,
          top: backButtonPositionTop,
          minWidth: theme.sizing.minTouchTarget,
          minHeight: theme.sizing.minTouchTarget,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <AntDesign name="left" size={30} color="white" />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>BEER PASSPORT</Text>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: MainHighlightColor, // Your desired background color
    padding: 10,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  headerTitle: {
    fontSize: Dimensions.get("window").width * 0.09,
    fontWeight: "bold",
    color: "white",
  },
});

const Stack = createNativeStackNavigator<RootStackParamList>();

function AuthenticatedTabs() {
  // Firebase can resolve before profile completion. Hold inbound links until
  // the authenticated shell is mounted and can provide a valid Back target.
  useEffect(() => {
    deepLinkCoordinator.setNavigationReady(true);
    return () => deepLinkCoordinator.setNavigationReady(false);
  }, []);

  return (
    <BottomTabNavigator
      header={CustomHeader}
      backHeader={(onBack) => <CustomHeaderWithBack onBack={onBack} />}
    />
  );
}

export default function RootNavigator() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("RootNavigator requires AuthProvider");
  const uid = auth.session.status === "signedIn" ? auth.session.uid : null;
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{
        header: ({ navigation }) => (
          <CustomHeaderWithBack onBack={navigation.goBack} />
        ),
      }}
    >
      <Stack.Screen
        name="Login"
        component={LoginScreen}
        options={{
          header: () => <CustomHeader />,
        }}
      />
      <Stack.Screen name="CreateNewAccount" component={CreatNewAccount} />
      <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
      {uid !== null && (
        <Stack.Screen
          name="BottomTabNavigator"
          navigationKey={uid}
          options={{ headerShown: false }}
          component={AuthenticatedTabs}
        />
      )}
    </Stack.Navigator>
  );
}
