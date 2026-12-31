/**
 * Root navigation (extracted from App.tsx in P0.8).
 *
 * Owns authentication routes and the UID-scoped tab shell.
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
import { Platform } from "react-native";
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

const Stack = createNativeStackNavigator<RootStackParamList>();

function AuthenticatedTabs() {
  // Firebase can resolve before profile completion. Hold inbound links until
  // the authenticated shell is mounted and can provide a valid Back target.
  useEffect(() => {
    deepLinkCoordinator.setNavigationReady(true);
    return () => deepLinkCoordinator.setNavigationReady(false);
  }, []);

  return <BottomTabNavigator />;
}

export default function RootNavigator() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("RootNavigator requires AuthProvider");
  const uid = auth.session.status === "signedIn" ? auth.session.uid : null;
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="CreateNewAccount" component={CreatNewAccount} />
      <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
      {uid !== null && (
        <Stack.Screen
          name="BottomTabNavigator"
          navigationKey={uid}
          component={AuthenticatedTabs}
        />
      )}
    </Stack.Navigator>
  );
}
