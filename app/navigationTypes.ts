import type { NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export type PrimaryTabs = {
  Home: undefined;
  SearchBeers: undefined;
  YourBeers: undefined;
};

export type RootStackParamList = PrimaryTabs & {
  Login: undefined;
  Category: { cat_id: number };
  Beer: { beer_id: number; collection_id?: number };
  Brewery: { brewery_id: number };
  CreateNewAccount: undefined;
  CompleteProfile: undefined;
  YourBadges: undefined;
  AllCollections: undefined;
  Collection: { collection_id: number };
  Friends: undefined;
  AddFriends: undefined;
  FriendProfile: { friend_id: number };
  BottomTabNavigator: NavigatorScreenParams<PrimaryTabs> | undefined;
  Notifications: undefined;
  SearchUsers: undefined;
  Profile: undefined;
  Account: undefined;
};

export interface CommonNavButtonProps {
  navigation: NativeStackScreenProps<
    RootStackParamList,
    "Account" | "Friends"
  >["navigation"];
}

export type LoginProps = NativeStackScreenProps<RootStackParamList, "Login">;
export type HomeProps = NativeStackScreenProps<RootStackParamList, "Home">;
export type CategoryProps = NativeStackScreenProps<
  RootStackParamList,
  "Category"
>;
export type BeerProps = NativeStackScreenProps<RootStackParamList, "Beer">;
export type BreweryProps = NativeStackScreenProps<
  RootStackParamList,
  "Brewery"
>;

export type CreateAccountProps = NativeStackScreenProps<
  RootStackParamList,
  "CreateNewAccount"
>;

export type CompleteProfileProps = NativeStackScreenProps<
  RootStackParamList,
  "CompleteProfile"
>;

export type YourBeersProps = NativeStackScreenProps<
  RootStackParamList,
  "YourBeers"
>;

export type SearchBeersProps = NativeStackScreenProps<
  RootStackParamList,
  "SearchBeers"
>;

export type YourBadgesProps = NativeStackScreenProps<
  RootStackParamList,
  "YourBadges"
>;

export type AllCollectionsProps = NativeStackScreenProps<
  RootStackParamList,
  "AllCollections"
>;

export type CollectionProps = NativeStackScreenProps<
  RootStackParamList,
  "Collection"
>;

export type FriendsProps = NativeStackScreenProps<
  RootStackParamList,
  "Friends"
>;

export type AddFriendsProps = NativeStackScreenProps<
  RootStackParamList,
  "AddFriends"
>;

export type FriendProfileProps = NativeStackScreenProps<
  RootStackParamList,
  "FriendProfile"
>;

export type NotificationsProps = NativeStackScreenProps<
  RootStackParamList,
  "Notifications"
>;

export type SearchUsersProps = NativeStackScreenProps<
  RootStackParamList,
  "SearchUsers"
>;

export type ProfileProps = NativeStackScreenProps<
  RootStackParamList,
  "Profile"
>;

export type AccountProps = NativeStackScreenProps<
  RootStackParamList,
  "Account"
>;

export type BottomTabNaviagtorProps = NativeStackScreenProps<
  RootStackParamList,
  "BottomTabNavigator"
>;
