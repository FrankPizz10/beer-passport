/**
 * Deep-link provider (P0.5) — replaces the legacy
 * Controllers/DeepLinkContext, which parsed only `?id=` beer links,
 * only while signed in (dropping signed-out links silently), and
 * disagreed with the React Navigation linking config in App.tsx
 * (which P0.5 removes: this pipeline is now the single owner of
 * inbound links; NavigationContainer gets no `linking` prop).
 *
 * Two components:
 *
 * - `DeepLinkIntake` mounts in App.tsx ABOVE the version gate and
 *   starts the expo-linking intake (see intake.ts), so links are
 *   captured even while the gate blocks or auth is initializing.
 * - `DeepLinkProvider` mounts where the old provider did (inside
 *   AuthProvider + NavigationContainer). It attaches the navigation
 *   sink to the coordinator, reports the gate's PUBLIC render state
 *   (versionGate context) and the P0.4 session status as access, and
 *   renders the dismissible invalid-link notice. The authenticated tab shell
 *   reports navigation readiness after profile completion. This provider
 *   unmounts when the
 *   gate blocks — which detaches the sink and marks navigation
 *   not-ready, so the coordinator can only hold links, never
 *   navigate, while the gate is up. On remount the held link resumes
 *   exactly once.
 */
import React, {
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import AuthContext from "../auth/AuthContext";
import { RootStackParamList } from "../app/navigationTypes";
import { useVersionGateRender } from "../versionGate/VersionGate";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "../components/AppText";
import {
  deepLinkCoordinator,
  type GateAccess,
  type SessionAccess,
} from "./coordinator";
import { startDeepLinkIntake } from "./intake";
import { HOME_DESTINATION, type DeepLinkDestination } from "./routes";
import type { DeepLinkRejection } from "./parse";

export function DeepLinkIntake() {
  useEffect(() => startDeepLinkIntake(), []);
  return null;
}

function navigateTo(
  navigation: NativeStackNavigationProp<RootStackParamList>,
  destination: DeepLinkDestination,
): void {
  switch (destination.screen) {
    case "Beer":
      navigation.navigate("BottomTabNavigator", {
        screen: "DiscoverTab",
        params: { screen: "Beer", params: destination.params, initial: false },
      });
      return;
    case "Collection":
      navigation.navigate("BottomTabNavigator", {
        screen: "DiscoverTab",
        params: {
          screen: "Collection",
          params: destination.params,
          initial: false,
        },
      });
      return;
    case "Brewery":
      navigation.navigate("BottomTabNavigator", {
        screen: "DiscoverTab",
        params: {
          screen: "Brewery",
          params: destination.params,
          initial: false,
        },
      });
      return;
    case "Category":
      navigation.navigate("BottomTabNavigator", {
        screen: "DiscoverTab",
        params: {
          screen: "Category",
          params: destination.params,
          initial: false,
        },
      });
      return;
    case "FriendProfile":
      navigation.navigate("BottomTabNavigator", {
        screen: "ActivityTab",
        params: {
          screen: "FriendProfile",
          params: destination.params,
          initial: false,
        },
      });
      return;
    case "BottomTabNavigator":
      navigation.navigate("BottomTabNavigator", {
        screen: "HomeTab",
        params: { screen: "Home", pop: true },
      });
      return;
  }
}

interface DeepLinkProviderProps {
  children: ReactNode;
}

export function DeepLinkProvider({ children }: DeepLinkProviderProps) {
  const { colors } = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const authContext = useContext(AuthContext);
  const gateRender = useVersionGateRender();
  const [rejection, setRejection] = useState<DeepLinkRejection | null>(null);

  if (!authContext) {
    throw new Error("DeepLinkProvider must be used within an AuthProvider");
  }
  const { session } = authContext;

  // Keep the latest navigation object reachable from the stable sink.
  const navigationRef = useRef(navigation);
  useEffect(() => {
    navigationRef.current = navigation;
  }, [navigation]);

  useEffect(() => {
    deepLinkCoordinator.attachSinks({
      navigate: (destination) => {
        navigateTo(navigationRef.current, destination);
      },
      onRejected: ({ rejection: rejected, navigateToDefault }) => {
        setRejection(rejected);
        if (navigateToDefault) {
          navigateTo(navigationRef.current, HOME_DESTINATION);
        }
      },
    });
    return () => {
      deepLinkCoordinator.setNavigationReady(false);
      deepLinkCoordinator.setSessionAccess("initializing");
      deepLinkCoordinator.setGateAccess("checking");
      deepLinkCoordinator.detachSinks();
    };
  }, []);

  useEffect(() => {
    const access: SessionAccess =
      session.status === "signedIn"
        ? "signedIn"
        : session.status === "signedOut"
          ? "signedOut"
          : "initializing";
    deepLinkCoordinator.setSessionAccess(access);
  }, [session]);

  useEffect(() => {
    const access: GateAccess =
      gateRender === "blocked"
        ? "blocked"
        : gateRender === "loading"
          ? "checking"
          : "allowed";
    deepLinkCoordinator.setGateAccess(access);
  }, [gateRender]);

  return (
    <>
      {children}
      {rejection !== null && (
        <View
          style={[
            styles.notice,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              shadowColor: colors.shadow,
            },
          ]}
          accessibilityLabel="That link could not be opened"
        >
          <AppText variant="bodySmall" style={styles.noticeText}>
            That link could not be opened. It may be incomplete or no longer
            valid.
          </AppText>
          <TouchableOpacity
            style={styles.dismissButton}
            accessibilityRole="button"
            accessibilityLabel="Dismiss link message"
            onPress={() => {
              setRejection(null);
              deepLinkCoordinator.clearRejection();
            }}
          >
            <AppText variant="bodySmall" color="title" weight="bold">
              Dismiss
            </AppText>
          </TouchableOpacity>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  notice: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 24,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  noticeText: {
    flex: 1,
  },
  dismissButton: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 8,
  },
});
