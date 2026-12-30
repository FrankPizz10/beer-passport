import type {
  CompositeScreenProps,
  NavigatorScreenParams,
} from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export type AuthenticatedStackParamList = {
  Home: undefined;
  SearchBeers: undefined;
  YourBeers: { section?: "tried" | "liked" } | undefined;
  Category: { cat_id: number };
  Beer: { beer_id: number; collection_id?: number };
  Brewery: { brewery_id: number };
  YourBadges: undefined;
  AllCollections: undefined;
  Collection: { collection_id: number };
  Friends: undefined;
  FriendProfile: { friend_id: number };
  Notifications: undefined;
  SearchUsers: undefined;
  Profile: undefined;
  Account: undefined;
  EditProfile: undefined;
};

export type PrimaryTabs = {
  HomeTab: NavigatorScreenParams<AuthenticatedStackParamList> | undefined;
  DiscoverTab: NavigatorScreenParams<AuthenticatedStackParamList> | undefined;
  ActivityTab: NavigatorScreenParams<AuthenticatedStackParamList> | undefined;
  PassportTab: NavigatorScreenParams<AuthenticatedStackParamList> | undefined;
};

// The outer stack contains only authentication and the authenticated shell.
export type RootStackParamList = {
  Login: undefined;
  CreateNewAccount: undefined;
  CompleteProfile: undefined;
  BottomTabNavigator: NavigatorScreenParams<PrimaryTabs> | undefined;
};

// Shared detail screens run in the current tab's native stack. Their
// navigation can also address the parent tabs and the outer auth stack.
type AuthenticatedScreenProps<Name extends keyof AuthenticatedStackParamList> =
  CompositeScreenProps<
    NativeStackScreenProps<AuthenticatedStackParamList, Name>,
    CompositeScreenProps<
      BottomTabScreenProps<PrimaryTabs>,
      NativeStackScreenProps<RootStackParamList>
    >
  >;

export interface CommonNavButtonProps {
  navigation: AuthenticatedScreenProps<"Account" | "Friends">["navigation"];
}

export type LoginProps = NativeStackScreenProps<RootStackParamList, "Login">;
export type CreateAccountProps = NativeStackScreenProps<
  RootStackParamList,
  "CreateNewAccount"
>;
export type CompleteProfileProps = NativeStackScreenProps<
  RootStackParamList,
  "CompleteProfile"
>;
export type HomeProps = AuthenticatedScreenProps<"Home">;
export type CategoryProps = AuthenticatedScreenProps<"Category">;
export type BeerProps = AuthenticatedScreenProps<"Beer">;
export type BreweryProps = AuthenticatedScreenProps<"Brewery">;
export type YourBeersProps = AuthenticatedScreenProps<"YourBeers">;
export type SearchBeersProps = AuthenticatedScreenProps<"SearchBeers">;
export type YourBadgesProps = AuthenticatedScreenProps<"YourBadges">;
export type AllCollectionsProps = AuthenticatedScreenProps<"AllCollections">;
export type CollectionProps = AuthenticatedScreenProps<"Collection">;
export type FriendsProps = AuthenticatedScreenProps<"Friends">;
export type FriendProfileProps = AuthenticatedScreenProps<"FriendProfile">;
export type NotificationsProps = AuthenticatedScreenProps<"Notifications">;
export type SearchUsersProps = AuthenticatedScreenProps<"SearchUsers">;
export type ProfileProps = AuthenticatedScreenProps<"Profile">;
export type EditProfileProps = AuthenticatedScreenProps<"EditProfile">;
export type AccountProps = AuthenticatedScreenProps<"Account">;
