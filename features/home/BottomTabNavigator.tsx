import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { RootStackParamList } from "../../app/navigationTypes";
import HomeScreen from "./HomeScreen";
import SearchBeers from "../search/SearchScreen";
import NotificationsScreen from "../social/NotificationsScreen";
import { Ionicons } from "@expo/vector-icons";
import YourBeersScreen from "../library/YourBeersScreen";
import { useState, useCallback } from "react";
import { auth } from "../../auth/firebase";
import { config } from "../../Constants/env";
import { View, Text } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useTheme } from "../../theme/ThemeProvider";

const Tab = createBottomTabNavigator<RootStackParamList>();

export const BottomTabNavigator = () => {
  const theme = useTheme();
  const [notificationCount, setNotificationCount] = useState(0);
  const [notificationIds, setNotificationIds] = useState<number[]>([]);

  useFocusEffect(
    useCallback(() => {
      const getUnViewedNotifications = async () => {
        try {
          const url = `${config.apiUrl}/api/notifications/unviewed`;
          const token = await auth.currentUser?.getIdToken();
          const response = await fetch(url, {
            headers: {
              Authorization: "Bearer " + token,
            },
          });
          const { unViewedCount, unViewedIds } = await response.json();
          setNotificationCount(unViewedCount);
          setNotificationIds(unViewedIds);
        } catch (error) {
          console.log("GetNotificationsError", error);
        }
      };

      // // Update notifications every 5 seconds (adjust the interval as needed)
      // const intervalId = setInterval(() => {
      //   getUnViewedNotifications();
      // }, 5000);

      // // Clean up the interval when the component unmounts
      // return () => clearInterval(intervalId);

      getUnViewedNotifications();
    }, []),
  );

  const handleNotificationsPress = () => {
    const updateUnViewedNotifications = async () => {
      try {
        const url = `${config.apiUrl}/api/notifications/view`;
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify({ notificationIds }),
        });
        if (response.status === 200) {
          setNotificationCount(0);
        }
      } catch (error) {
        console.log("GetNotificationsError", error);
      }
    };
    updateUnViewedNotifications();
  };

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: theme.colors.highlight,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.borderMuted,
          borderTopWidth: 1,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginBottom: 3,
        },
        tabBarIcon: ({ focused, color, size }) => {
          if (route.name === "Home") {
            return (
              <Ionicons
                name={focused ? "home" : "home-outline"}
                size={size}
                color={color}
              />
            );
          } else if (route.name === "SearchBeers") {
            return (
              <Ionicons
                name={focused ? "search" : "search-outline"}
                size={size}
                color={color}
              />
            );
          } else if (route.name === "Notifications") {
            return (
              <View>
                <Ionicons
                  name={focused ? "notifications" : "notifications-outline"}
                  size={size}
                  color={color}
                />
                {notificationCount > 0 && (
                  <View
                    style={{
                      position: "absolute",
                      right: -8,
                      top: -5,
                      backgroundColor: theme.colors.danger,
                      borderRadius: 9,
                      minWidth: 17,
                      height: 17,
                      justifyContent: "center",
                      alignItems: "center",
                      paddingHorizontal: 3,
                    }}
                  >
                    <Text
                      style={{
                        color: theme.colors.dangerText,
                        fontSize: 10,
                        fontWeight: "bold",
                      }}
                    >
                      {notificationCount}
                    </Text>
                  </View>
                )}
              </View>
            );
          } else if (route.name === "YourBeers") {
            return (
              <Ionicons
                name={focused ? "book" : "book-outline"}
                size={size}
                color={color}
              />
            );
          }
        },
        tabBarLabel:
          route.name === "SearchBeers"
            ? "Discover"
            : route.name === "YourBeers"
              ? "Passport"
              : route.name === "Notifications"
                ? "Activity"
                : "Home",
      })}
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
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ headerShown: false }}
        listeners={{
          tabPress: () => {
            handleNotificationsPress();
          },
        }}
      />
      <Tab.Screen
        name="YourBeers"
        component={YourBeersScreen}
        options={{ headerShown: false }}
      />
    </Tab.Navigator>
  );
};
