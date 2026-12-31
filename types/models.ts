/**
 * Legacy API payload types (V1), mirroring the server's row shapes
 * for the endpoints that have not yet migrated to the Zod schemas in
 * api/schemas/. New endpoints define their types in api/schemas/ and
 * features/<domain>/; extend this file only when a legacy helper in
 * api/legacyRequests.ts needs a type it does not have yet.
 *
 * Moved from Models/SQLData.ts in P0.8 when the V1 Models/ folder was
 * dissolved into its owning boundaries.
 */
export type BasicBeer = {
  id: number;
  name: string;
  last_mod: number;
};

export type BasicBrewery = {
  id: number;
  name: string;
  last_mod?: number;
};

export interface Brewery extends BasicBrewery {
  address1: string;
  address2: string;
  city: string;
  state: string;
  code: string;
  country: string;
  phone: string;
  website: string;
  descript: string;
  add_user: number;
}

export interface Beer extends BasicBeer {
  brewery_id: number;
  cat_id: number;
  style_id: number;
  abv: number;
  ibu: number;
  srm: number;
  upc: number;
  filepath: string;
  descript: string;
  add_user: number;
  style?: Style;
  category?: Category;
  brewery?: Brewery;
}

export interface Category {
  id: number;
  cat_name: string;
  last_mod: number;
}

export interface Style {
  id: number;
  cat_id: number;
  style_name: string;
  last_mod: number;
}

export interface BeerId {
  id: number;
}

export interface User {
  id: number;
  user_name: string;
  private: boolean;
}

export interface UserBeer {
  id?: number;
  user_id: number;
  beer_id: number;
  liked: boolean;
  collection_id?: number;
  beers?: Beer[];
  created_at?: string;
  updated_at?: string;
}

export interface Collection {
  id: number;
  name: string;
  difficulty: number;
  description: string;
}

export interface UserBadge {
  id: string;
  user_id: number;
  earned: boolean;
  progress: number;
  updated_at: Date;
  collection: Collection;
}

export interface CollectionBeer {
  id: number;
  collection_id: number;
  beer_id: number;
}

export interface Friend {
  id: number;
  user_1: number;
  user_2: number;
  users_friends_user_1Tousers?: User;
  users_friends_user_2Tousers: User;
}

export interface Notification {
  id: number;
  user_id: number;
  type: NotificationType;
  message: string;
  viewed: boolean;
}

export enum NotificationType {
  NEW_FRIEND = "NEW_FRIEND",
  BADGE_EARNED = "BADGE_EARNED",
}
