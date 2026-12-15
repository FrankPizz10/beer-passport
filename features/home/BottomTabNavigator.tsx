import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { RootStackParamList } from "../../app/navigationTypes";
import HomeScreen from "./HomeScreen";
import SearchBeers from "../search/SearchScreen";
import { Ionicons } from "@expo/vector-icons";
import YourBeersScreen from "../library/YourBeersScreen";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

type PrimaryTabs = Pick<
  RootStackParamList,
  "Home" | "SearchBeers" | "YourBeers"
>;
const Tab = createBottomTabNavigator<PrimaryTabs>();

const destinations = {
  Home: { title: "Home", selected: "home", idle: "home-outline" },
  SearchBeers: {
    title: "Discover",
    selected: "search",
    idle: "search-outline",
  },
  YourBeers: {
    title: "Passport",
    selected: "bookmark",
    idle: "bookmark-outline",
  },
} as const;

export const BottomTabNavigator = ({ header }: { header: () => ReactNode }) => {
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => {
        const destination = destinations[route.name];
        return {
          header,
          title: destination.title,
          tabBarAccessibilityLabel: destination.title,
          tabBarActiveTintColor: colors.accentEarned,
          tabBarInactiveTintColor: colors.textInverse,
          tabBarStyle: {
            backgroundColor: colors.surfaceInverse,
            borderTopWidth: 0,
          },
          tabBarHideOnKeyboard: true,
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? destination.selected : destination.idle}
              size={size}
              color={color}
            />
          ),
          tabBarLabel: ({ focused, color }) => (
            <Text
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
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <Tab.Screen
        name="SearchBeers"
        component={SearchBeers}
        options={{ headerShown: false }}
      />
      <Tab.Screen name="YourBeers" component={YourBeersScreen} />
    </Tab.Navigator>
  );
};
