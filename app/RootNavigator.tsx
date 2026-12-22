/**
 * Root navigation (extracted from App.tsx in P0.8).
 *
 * Owns the native-stack route table and the shared headers. The route
 * inventory here is a product contract: routes are added or renamed
 * only deliberately, and the deep-link route table in
 * deepLinks/routes.ts must stay consistent with these names. Screen
 * components live under features/<domain>/; this module only wires
 * them into the stack.
 *
 * Rendered inside `AppProviders` (app/AppProviders.tsx), which
 * supplies the NavigationContainer, the version gate, the auth
 * provider, and the deep-link delivery sink.
 */
import React from "react";
import { useNavigation } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Device from "expo-device";
import { AntDesign } from "@expo/vector-icons";
import {
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Dimensions,
  Platform,
} from "react-native";
import { MainHighlightColor } from "../theme/colors";
import type { RootStackParamList } from "./navigationTypes";
import LoginScreen from "../features/auth/LoginScreen";
import CompleteProfileScreen from "../features/auth/CompleteProfile";
import CategoryScreen from "../features/catalog/CategoryScreen";
import BeerScreen from "../features/catalog/BeerScreen";
import CreatNewAccount from "../features/auth/CreateNewAccount";
import YourBeersScreen from "../features/library/YourBeersScreen";
import YourBadgesScreen from "../features/library/YourBadgesScreen";
import AllCollectionsScreen from "../features/collections/AllCollectionsScreen";
import CollectionScreen from "../features/collections/CollectionScreen";
import FriendScreen from "../features/social/FriendScreen";
import OtherUserScreen from "../features/social/OtherUserScreen";
import { BottomTabNavigator } from "../features/home/BottomTabNavigator";
import SearchUsersScreen from "../features/search/SearchUsersScreen";
import NotificationsScreen from "../features/social/NotificationsScreen";
import ProfileScreen from "../features/account/ProfileScreen";
import AccountScreen from "../features/account/AccountScreen";
import BreweryScreen from "../features/catalog/BreweryScreen";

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
      <Text style={styles.headerTitle} maxFontSizeMultiplier={1}>
        BEER PASSPORT
      </Text>
    </SafeAreaView>
  );
};

const CustomHeaderWithBack = () => {
  const navigation = useNavigation();
  const screenWidth = Dimensions.get("window").width;
  const screenHeight = Dimensions.get("window").height;
  const headerHeight = screenHeight * 0.15;
  const backButtonPositionTop = headerHeight * 0.5;
  const backButtonPositionLeft = screenWidth * 0.03;
  return (
    <SafeAreaView style={{ ...styles.headerContainer, height: headerHeight }}>
      <TouchableOpacity
        onPress={() => {
          navigation.goBack();
        }}
        style={{
          position: "absolute",
          left: backButtonPositionLeft,
          top: backButtonPositionTop,
        }}
      >
        <AntDesign name="left" size={30} color="white" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} maxFontSizeMultiplier={1}>
        BEER PASSPORT
      </Text>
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

export default function RootNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{
        header: () => <CustomHeaderWithBack />,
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
      <Stack.Screen
        name="Category"
        component={CategoryScreen}
        options={{ header: () => null }}
      />
      <Stack.Screen
        name="Beer"
        component={BeerScreen}
        options={{ header: () => null }}
      />
      <Stack.Screen
        name="Brewery"
        component={BreweryScreen}
        options={{ header: () => null }}
      />
      <Stack.Screen name="YourBeers" component={YourBeersScreen} />
      <Stack.Screen name="YourBadges" component={YourBadgesScreen} />
      <Stack.Screen name="Collection" component={CollectionScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Friends" component={FriendScreen} />
      <Stack.Screen name="SearchUsers" component={SearchUsersScreen} />
      <Stack.Screen name="FriendProfile" component={OtherUserScreen} />
      <Stack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="AllCollections" component={AllCollectionsScreen} />
      <Stack.Screen
        name="Account"
        component={AccountScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="BottomTabNavigator" options={{ headerShown: false }}>
        {() => <BottomTabNavigator header={CustomHeader} />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
