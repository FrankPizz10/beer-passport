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
  StyleSheet,
  TouchableOpacity,
  View,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "../components/AppText";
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

export const CustomHeader = () => {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      style={[styles.headerContainer, { backgroundColor: colors.primary }]}
    >
      <HeaderTitle />
    </SafeAreaView>
  );
};

function HeaderTitle() {
  return (
    <AppText
      variant="display"
      color="primaryText"
      accessibilityRole="header"
      align="center"
      style={styles.headerTitle}
    >
      BEER PASSPORT
    </AppText>
  );
}

export const CustomHeaderWithBack = ({ onBack }: { onBack: () => void }) => {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= 1.5;
  const target = theme.sizing.minTouchTarget;
  return (
    <SafeAreaView
      style={[
        styles.headerContainer,
        { backgroundColor: theme.colors.primary },
      ]}
    >
      <View
        testID="header-navigation-row"
        style={[styles.headerRow, stacked && styles.headerStack]}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={onBack}
          style={[
            styles.backButton,
            stacked && styles.backButtonStacked,
            { minWidth: target, minHeight: target },
          ]}
        >
          <AntDesign
            name="left"
            size={30}
            color={theme.colors.primaryText}
            accessible={false}
          />
        </TouchableOpacity>
        <HeaderTitle />
        {!stacked && <View style={{ width: target }} />}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    padding: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  headerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  headerStack: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  backButton: {
    alignItems: "center",
    justifyContent: "center",
  },
  backButtonStacked: { alignSelf: "flex-start" },
  headerTitle: {
    flexShrink: 1,
    flexGrow: 1,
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
