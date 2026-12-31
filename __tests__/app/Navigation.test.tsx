import React from "react";
import { afterEach, expect, it, jest } from "@jest/globals";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BackHandler, Pressable, Text, TextInput, View } from "react-native";
import AuthContext from "../../auth/AuthContext";
import RootNavigator from "../../app/RootNavigator";
import { DeepLinkProvider } from "../../deepLinks/DeepLinkProvider";
import { deepLinkCoordinator } from "../../deepLinks/coordinator";
import { ThemeProvider } from "../../theme";
import type {
  CommonNavButtonProps,
  RootStackParamList,
} from "../../app/navigationTypes";
import type { DeletionState } from "../../auth/deletion";
import { StackScreenHeader } from "../../components/StackScreenHeader";
import MockDeleteAccountButton from "../../features/account/DeleteAccountButton";

let mockCurrentUid: string | null = "alice";
let mockDeletionListener: ((state: DeletionState) => void) | undefined;
const mockStartDeletion = jest.fn<(uid: string) => Promise<void>>();

jest.mock("../../features/social/notificationHooks", () => ({
  useUnreadNotifications: () => ({ data: { unViewedCount: 0 } }),
}));

jest.mock("../../auth/firebase", () => ({
  getAuthInstance: () => ({
    currentUser: mockCurrentUid ? { uid: mockCurrentUid } : null,
  }),
}));
jest.mock("../../features/account/api", () => ({
  updateAccountPrivacy: jest.fn(),
  syncAccountEmail: jest.fn(),
}));
jest.mock("../../auth/deletionClient", () => ({
  createAccountDeletionFlow: () => ({
    getState: () => ({ status: "idle" }),
    subscribe: (listener: (state: DeletionState) => void) => {
      mockDeletionListener = listener;
      return () => {
        mockDeletionListener = undefined;
      };
    },
    start: (uid: string) => mockStartDeletion(uid),
  }),
}));

jest.mock("../../auth/AuthContext", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return { __esModule: true, default: React.createContext(null) };
});
jest.mock("../../versionGate/VersionGate", () => ({
  useVersionGateRender: () => "allowed",
}));
jest.mock("expo-device", () => ({ isDevice: false }));
jest.mock("@expo/vector-icons", () => ({
  AntDesign: () => null,
  Ionicons: () => null,
}));

function MockSearchInput() {
  const [value, setValue] = React.useState("");
  return (
    <TextInput
      accessibilityLabel="Discover search"
      value={value}
      onChangeText={setValue}
    />
  );
}

// Real navigators with inert screens: the controls below exercise actions at
// the same hierarchy level as the production screens, without network calls.
function mockScreen(
  name: string,
  props: {
    navigation: {
      navigate: (...args: unknown[]) => void;
      replace: (...args: unknown[]) => void;
      goBack: () => void;
    };
    route: {
      params?: { beer_id?: number; collection_id?: number; friend_id?: number };
    };
  },
) {
  const { navigation, route } = props;
  return (
    <View>
      {name === "SearchBeers" && <MockSearchInput />}
      <Text>
        {name}
        {route.params?.beer_id ? ` ${route.params.beer_id}` : ""}
        {route.params?.friend_id ? ` ${route.params.friend_id}` : ""}
      </Text>
      {name === "Home" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Home open notifications"
          onPress={() =>
            navigation.navigate("ActivityTab", {
              screen: "Notifications",
              pop: true,
            })
          }
        >
          <Text>Notifications</Text>
        </Pressable>
      )}
      {name === "Login" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Complete profile"
          onPress={() => navigation.replace("CompleteProfile")}
        >
          <Text>Complete profile</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} open beer`}
        onPress={() => navigation.navigate("Beer", { beer_id: 17 })}
      >
        <Text>Open beer</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} open collection`}
        onPress={() => navigation.navigate("Collection", { collection_id: 3 })}
      >
        <Text>Open collection</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} open friends`}
        onPress={() => navigation.navigate("Friends")}
      >
        <Text>Open friends</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} open account`}
        onPress={() => navigation.navigate("Account")}
      >
        <Text>Open account</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} open search users`}
        onPress={() => navigation.navigate("SearchUsers")}
      >
        <Text>Search users</Text>
      </Pressable>
      {![
        "Login",
        "CompleteProfile",
        "Home",
        "SearchBeers",
        "Notifications",
        "YourBeers",
      ].includes(name) && (
        <StackScreenHeader
          title={name}
          backLabel={`${name} back`}
          onBack={() => navigation.goBack()}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} enter app`}
        onPress={() => navigation.replace("BottomTabNavigator")}
      >
        <Text>Enter app</Text>
      </Pressable>
    </View>
  );
}

jest.mock("../../features/auth/LoginScreen", () => ({
  __esModule: true,
  default: function MockLogin(props: never) {
    return mockScreen("Login", props);
  },
}));
jest.mock("../../features/auth/CreateNewAccount", () => ({
  __esModule: true,
  default: function MockCreateNewAccount(props: never) {
    return mockScreen("CreateNewAccount", props);
  },
}));
jest.mock("../../features/auth/CompleteProfile", () => ({
  __esModule: true,
  default: function MockCompleteProfile(props: never) {
    return mockScreen("CompleteProfile", props);
  },
}));
jest.mock("../../features/home/HomeScreen", () => ({
  __esModule: true,
  default: function MockHome(props: never) {
    return mockScreen("Home", props);
  },
}));
jest.mock("../../features/search/SearchScreen", () => ({
  __esModule: true,
  default: function MockSearchBeers(props: never) {
    return mockScreen("SearchBeers", props);
  },
}));
jest.mock("../../features/library/YourBeersScreen", () => ({
  __esModule: true,
  default: function MockYourBeers(props: never) {
    return mockScreen("YourBeers", props);
  },
}));
jest.mock("../../features/social/NotificationsScreen", () => ({
  __esModule: true,
  default: function MockNotifications(props: never) {
    return mockScreen("Notifications", props);
  },
}));
jest.mock("../../features/catalog/CategoryScreen", () => ({
  __esModule: true,
  default: function MockCategory(props: never) {
    return mockScreen("Category", props);
  },
}));
jest.mock("../../features/catalog/BeerScreen", () => ({
  __esModule: true,
  default: function MockBeer(props: never) {
    return mockScreen("Beer", props);
  },
}));
jest.mock("../../features/catalog/BreweryScreen", () => ({
  __esModule: true,
  default: function MockBrewery(props: never) {
    return mockScreen("Brewery", props);
  },
}));
jest.mock("../../features/library/YourBadgesScreen", () => ({
  __esModule: true,
  default: function MockYourBadges(props: never) {
    return mockScreen("YourBadges", props);
  },
}));
jest.mock("../../features/collections/AllCollectionsScreen", () => ({
  __esModule: true,
  default: function MockAllCollections(props: never) {
    return mockScreen("AllCollections", props);
  },
}));
jest.mock("../../features/collections/CollectionScreen", () => ({
  __esModule: true,
  default: function MockCollection(props: never) {
    return mockScreen("Collection", props);
  },
}));
jest.mock("../../features/social/FriendScreen", () => ({
  __esModule: true,
  default: function MockFriends(props: never) {
    return mockScreen("Friends", props);
  },
}));
jest.mock("../../features/social/OtherUserScreen", () => ({
  __esModule: true,
  default: function MockFriendProfile(props: never) {
    return mockScreen("FriendProfile", props);
  },
}));
jest.mock("../../features/search/SearchUsersScreen", () => ({
  __esModule: true,
  default: function MockSearchUsers(props: never) {
    return mockScreen("SearchUsers", props);
  },
}));
jest.mock("../../features/account/ProfileScreen", () => ({
  __esModule: true,
  default: function MockProfile(props: never) {
    return mockScreen("Profile", props);
  },
}));
jest.mock("../../features/account/AccountScreen", () => ({
  __esModule: true,
  default: function MockAccount(props: never) {
    return (
      <>
        {mockScreen("Account", props)}
        <MockDeleteAccountButton
          navigation={(props as CommonNavButtonProps).navigation}
        />
      </>
    );
  },
}));

afterEach(cleanup);

const ref = createNavigationContainerRef<RootStackParamList>();
function tree(uid: string | null) {
  const session = uid
    ? { status: "signedIn" as const, uid }
    : { status: "signedOut" as const };
  return (
    <ThemeProvider>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 44, right: 0, bottom: 34, left: 0 },
        }}
      >
        <AuthContext.Provider
          value={{ session } as React.ContextType<typeof AuthContext>}
        >
          <NavigationContainer ref={ref}>
            <DeepLinkProvider>
              <RootNavigator />
            </DeepLinkProvider>
          </NavigationContainer>
        </AuthContext.Provider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

it("shows four tabs after authentication and keeps details within the selected tab", async () => {
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Home"));
  expect(screen.queryByTestId("header-navigation-row")).toBeNull();
  for (const label of ["Home", "Discover", "Updates", "Passport"])
    expect(screen.getByLabelText(label)).toBeTruthy();
  expect(
    screen
      .getAllByText("Home")
      .some((element) => element.props.maxFontSizeMultiplier === 1.3),
  ).toBe(true);
  await fireEvent.press(screen.getByLabelText("Discover"));
  await fireEvent.press(screen.getByLabelText("SearchBeers open beer"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Beer"));
  expect(screen.getByLabelText("Updates")).toBeTruthy();
  expect(screen.getAllByTestId("header-navigation-row")).toHaveLength(1);
  expect(screen.queryByText("BEER PASSPORT")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Beer back"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("SearchBeers"));
});

it("opens Notifications from Home even when Activity was left in Friends", async () => {
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await fireEvent.press(screen.getByLabelText("Updates"));
  await fireEvent.press(screen.getByLabelText("Notifications open friends"));
  await fireEvent.press(screen.getByLabelText("Home"));
  await fireEvent.press(screen.getByLabelText("Home open notifications"));
  await waitFor(() =>
    expect(ref.getCurrentRoute()?.name).toBe("Notifications"),
  );
  expect(ref.getCurrentRoute()?.name).not.toBe("Friends");
});

it("preserves separate tab histories and returns only the reselected tab to its root", async () => {
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await fireEvent.press(screen.getByLabelText("Home open collection"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Collection"));
  await fireEvent.press(screen.getByLabelText("Discover"));
  await fireEvent.changeText(screen.getByLabelText("Discover search"), "lager");
  await fireEvent.press(screen.getByLabelText("SearchBeers open beer"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Beer"));
  await fireEvent.press(screen.getByLabelText("Updates"));
  expect(ref.getCurrentRoute()?.name).toBe("Notifications");
  await fireEvent.press(screen.getByLabelText("Notifications open friends"));
  await fireEvent.press(screen.getByLabelText("Friends open search users"));
  expect(ref.getCurrentRoute()?.name).toBe("SearchUsers");
  await fireEvent.press(screen.getByLabelText("Discover"));
  expect(ref.getCurrentRoute()?.name).toBe("Beer");
  await fireEvent.press(screen.getByLabelText("Home"));
  expect(ref.getCurrentRoute()?.name).toBe("Collection");
  await fireEvent.press(screen.getByLabelText("Home"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Home"));
  await fireEvent.press(screen.getByLabelText("Updates"));
  expect(ref.getCurrentRoute()?.name).toBe("SearchUsers");
  const goBack = screen.getByLabelText("SearchUsers back");
  await fireEvent.press(goBack);
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Friends"));
  await fireEvent.press(screen.getByLabelText("Discover"));
  await fireEvent.press(screen.getByLabelText("Discover"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("SearchBeers"));
  expect(
    screen.getByLabelText("Discover search").props.value ??
      screen.getByLabelText("Discover search").props.defaultValue,
  ).toBe("lager");
});

it("holds a cold link through authentication, opens the correct stack once, and preserves warm link back history", async () => {
  const screen = await render(tree(null));
  await act(() =>
    deepLinkCoordinator.handleUrl("beerpassport://beers/847", "initial"),
  );
  expect(ref.getCurrentRoute()?.name).toBe("Login");
  await screen.rerender(tree("alice"));
  expect(ref.getCurrentRoute()?.name).toBe("Login");
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await waitFor(() =>
    expect(ref.getCurrentRoute()).toMatchObject({
      name: "Beer",
      params: { beer_id: 847 },
    }),
  );
  await act(() =>
    deepLinkCoordinator.handleUrl(
      "https://web.beer-passport.com/beers/847",
      "event",
    ),
  );
  await fireEvent.press(screen.getByLabelText("Beer back"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("SearchBeers"));
  await act(() =>
    deepLinkCoordinator.handleUrl("beerpassport://users/932", "event"),
  );
  await waitFor(() =>
    expect(ref.getCurrentRoute()).toMatchObject({
      name: "FriendProfile",
      params: { friend_id: 932 },
    }),
  );
  await fireEvent.press(screen.getByLabelText("FriendProfile back"));
  await waitFor(() =>
    expect(ref.getCurrentRoute()?.name).toBe("Notifications"),
  );
});

it("holds a link after Firebase sign-in until profile completion enters the tab shell", async () => {
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Complete profile"));
  await act(() =>
    deepLinkCoordinator.handleUrl("beerpassport://beers/1847", "event"),
  );
  expect(ref.getCurrentRoute()?.name).toBe("CompleteProfile");
  expect(deepLinkCoordinator.getPendingDestination()).toMatchObject({
    screen: "Beer",
    params: { beer_id: 1847 },
  });

  await fireEvent.press(screen.getByLabelText("CompleteProfile enter app"));
  await waitFor(() =>
    expect(ref.getCurrentRoute()).toMatchObject({
      name: "Beer",
      params: { beer_id: 1847 },
    }),
  );
  expect(deepLinkCoordinator.getPendingDestination()).toBeNull();
  await fireEvent.press(screen.getByLabelText("Beer back"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("SearchBeers"));
});

it.each(["sign-out", "account deletion"])(
  "clears the authenticated navigation tree on %s",
  async () => {
    const screen = await render(tree("alice"));
    await fireEvent.press(screen.getByLabelText("Login enter app"));
    await fireEvent.press(screen.getByLabelText("Home open beer"));
    expect(ref.getCurrentRoute()?.name).toBe("Beer");
    await screen.rerender(tree(null));
    await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Login"));
    expect(ref.canGoBack()).toBe(false);
    await screen.rerender(tree("bob"));
    await fireEvent.press(screen.getByLabelText("Login enter app"));
    await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Home"));
    expect(ref.canGoBack()).toBe(false);
  },
);

it("clears the previous navigation history when the deletion UI completes", async () => {
  mockCurrentUid = "alice";
  mockStartDeletion.mockReset().mockResolvedValue(undefined);
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await fireEvent.press(screen.getByLabelText("Home open beer"));
  await fireEvent.press(screen.getByLabelText("Beer open account"));
  await fireEvent.press(screen.getByLabelText("Confirm account deletion"));
  expect(mockStartDeletion).toHaveBeenCalledWith("alice");

  mockCurrentUid = null;
  await act(() => mockDeletionListener?.({ status: "complete" }));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Login"));
  expect(ref.canGoBack()).toBe(false);
  await screen.rerender(tree(null));

  mockCurrentUid = "bob";
  await screen.rerender(tree("bob"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Home"));
  expect(ref.canGoBack()).toBe(false);
});

it("does not navigate away if a different account exists when deletion completes", async () => {
  mockCurrentUid = "alice";
  mockStartDeletion.mockReset().mockResolvedValue(undefined);
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await fireEvent.press(screen.getByLabelText("Home open account"));
  await fireEvent.press(screen.getByLabelText("Confirm account deletion"));

  mockCurrentUid = "bob";
  await act(() => mockDeletionListener?.({ status: "complete" }));
  expect(ref.getCurrentRoute()?.name).toBe("Account");
});

it("drops the prior account's tab stacks when Firebase switches identities", async () => {
  const screen = await render(tree("alice"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await fireEvent.press(screen.getByLabelText("Home open beer"));
  await screen.rerender(tree("bob"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Login"));
  await fireEvent.press(screen.getByLabelText("Login enter app"));
  await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Home"));
  expect(ref.canGoBack()).toBe(false);
});

it("handles a hardware Back event in the current stack and yields at the root", async () => {
  let backHandler:
    Parameters<typeof BackHandler.addEventListener>[1] | undefined;
  const subscription = jest
    .spyOn(BackHandler, "addEventListener")
    .mockImplementation((event, handler) => {
      if (event === "hardwareBackPress") backHandler = handler;
      return { remove: () => undefined };
    });
  try {
    const screen = await render(tree("alice"));
    await fireEvent.press(screen.getByLabelText("Login enter app"));
    await fireEvent.press(screen.getByLabelText("Home open beer"));
    let handled: boolean | null | undefined;
    await act(() => {
      handled = backHandler?.({} as never);
    });
    expect(handled).toBe(true);
    await waitFor(() => expect(ref.getCurrentRoute()?.name).toBe("Home"));
    await act(() => {
      handled = backHandler?.({} as never);
    });
    expect(handled).toBe(false);
  } finally {
    subscription.mockRestore();
  }
});

it.each([
  ["collections", "Collection", "collection_id", 1831],
  ["breweries", "Brewery", "brewery_id", 1832],
  ["categories", "Category", "cat_id", 1833],
])(
  "opens a %s link in Discover above its root",
  async (segment, routeName, paramName, id) => {
    const screen = await render(tree("alice"));
    await fireEvent.press(screen.getByLabelText("Login enter app"));
    await act(() =>
      deepLinkCoordinator.handleUrl(`beerpassport://${segment}/${id}`, "event"),
    );
    await waitFor(() =>
      expect(ref.getCurrentRoute()).toMatchObject({
        name: routeName,
        params: { [paramName]: id },
      }),
    );
    await act(() => ref.goBack());
    await waitFor(() =>
      expect(ref.getCurrentRoute()?.name).toBe("SearchBeers"),
    );
  },
);
