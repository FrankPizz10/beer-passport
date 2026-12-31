import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { DiscoverArtwork } from "../search/DiscoverArtwork";
import { useUnreadNotifications } from "../social/notificationHooks";
import type {
  PrimaryTabs,
  AuthenticatedStackParamList,
} from "../../app/navigationTypes";
import { useTheme } from "../../theme/ThemeProvider";
import HomeScreen from "./HomeScreen";
import SearchBeers from "../search/SearchScreen";
import YourBeersScreen from "../library/YourBeersScreen";
import NotificationsScreen from "../social/NotificationsScreen";
import CategoryScreen from "../catalog/CategoryScreen";
import BeerScreen from "../catalog/BeerScreen";
import BreweryScreen from "../catalog/BreweryScreen";
import YourBadgesScreen from "../library/YourBadgesScreen";
import AllCollectionsScreen from "../collections/AllCollectionsScreen";
import CollectionScreen from "../collections/CollectionScreen";
import FriendScreen from "../social/FriendScreen";
import SearchUsersScreen from "../search/SearchUsersScreen";
import OtherUserScreen from "../social/OtherUserScreen";
import ProfileScreen from "../account/ProfileScreen";
import AccountScreen from "../account/AccountScreen";
import EditProfileScreen from "../account/EditProfileScreen";

const Tab = createBottomTabNavigator<PrimaryTabs>();
const Stack = createNativeStackNavigator<AuthenticatedStackParamList>();

type TabRoot = "Home" | "SearchBeers" | "Notifications" | "YourBeers";

/** Each tab owns its own stack; detail components are shared, not duplicated. */
function TabStack({ root }: { root: TabRoot }) {
  return (
    <Stack.Navigator
      initialRouteName={root}
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="SearchBeers" component={SearchBeers} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="YourBeers" component={YourBeersScreen} />
      <Stack.Screen name="Category" component={CategoryScreen} />
      <Stack.Screen name="Beer" component={BeerScreen} />
      <Stack.Screen name="Brewery" component={BreweryScreen} />
      <Stack.Screen name="YourBadges" component={YourBadgesScreen} />
      <Stack.Screen name="Collection" component={CollectionScreen} />
      <Stack.Screen name="Friends" component={FriendScreen} />
      <Stack.Screen name="SearchUsers" component={SearchUsersScreen} />
      <Stack.Screen name="FriendProfile" component={OtherUserScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="AllCollections" component={AllCollectionsScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="Account" component={AccountScreen} />
    </Stack.Navigator>
  );
}

const destinations = {
  HomeTab: {
    title: "Home",
    selected: "home",
    idle: "home-outline",
    root: "Home",
  },
  DiscoverTab: {
    title: "Discover",
    selected: "search",
    idle: "search-outline",
    root: "SearchBeers",
  },
  ActivityTab: {
    title: "Updates",
    selected: "notifications",
    idle: "notifications-outline",
    root: "Notifications",
  },
  PassportTab: {
    title: "Passport",
    selected: "bookmark",
    idle: "bookmark-outline",
    root: "YourBeers",
  },
} as const;

export const BottomTabNavigator = () => {
  const { colors } = useTheme();
  const unread = useUnreadNotifications().data?.unViewedCount ?? 0;

  return (
    <Tab.Navigator
      backBehavior="history"
      screenOptions={({ route }) => {
        const destination = destinations[route.name];
        return {
          headerShown: false,
          title: destination.title,
          tabBarAccessibilityLabel: destination.title,
          tabBarActiveTintColor: colors.accentEarned,
          tabBarInactiveTintColor: colors.textInverse,
          tabBarStyle: {
            backgroundColor: colors.surfaceInverse,
            borderTopWidth: 0,
          },
          tabBarBadge:
            route.name === "ActivityTab" && unread > 0
              ? unread > 99
                ? "99+"
                : unread
              : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accentEarned,
            color: colors.accentEarnedText,
          },
          tabBarIcon: ({ focused, color, size }) =>
            route.name === "ActivityTab" ? (
              <View style={{ alignItems: "center" }}>
                <DiscoverArtwork name="bell" size={size} inverse />
                {focused && (
                  <View
                    style={{
                      width: 16,
                      height: 2,
                      backgroundColor: colors.accentEarned,
                      borderRadius: 2,
                    }}
                  />
                )}
              </View>
            ) : (
              <Ionicons
                name={focused ? destination.selected : destination.idle}
                size={size}
                color={color}
              />
            ),
          // Tab captions are space-constrained navigation chrome; see the
          // documented 130% exception in docs/architecture.md.
          tabBarLabel: ({ focused, color }) => (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                color,
                fontSize: 12,
                fontWeight: focused ? "bold" : "500",
                marginBottom: 3,
              }}
            >
              {destination.title}
            </Text>
          ),
        };
      }}
    >
      {(Object.keys(destinations) as (keyof PrimaryTabs)[]).map((name) => (
        <Tab.Screen key={name} name={name}>
          {() => <TabStack root={destinations[name].root} />}
        </Tab.Screen>
      ))}
    </Tab.Navigator>
  );
};
