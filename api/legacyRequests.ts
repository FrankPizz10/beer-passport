/**
 * Legacy request helpers (V1), frozen.
 *
 * These helpers predate the typed API client (api/client.ts) and call
 * `fetch` directly. Per AGENTS.md: never add new functions here —
 * migrate endpoints onto the typed client and the domain hooks in
 * features/<domain>/ instead (see docs/api-and-data.md for the
 * migration plan and the endpoint inventory). Existing callers keep
 * working unchanged; the request/response contracts are the ones the
 * screens have always used.
 *
 * Moved from Models/Requests.ts in P0.8 when the V1 Models/ folder
 * was dissolved into its owning boundaries.
 */
import { config } from "../Constants/env";
import {
  Beer,
  Collection,
  CollectionBeer,
  Friend,
  User,
  UserBeer,
  BasicBeer,
  Notification,
  BasicBrewery,
} from "../types/models";
import { auth } from "../auth/firebase";
import { ApiError } from "./errors";
import { friendRequestResult } from "./socialContract";

export const fetchAllBeers = async (): Promise<BasicBeer[]> => {
  const url = `${config.apiUrl}/api/beers/basic`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  const beers = await response.json();
  return beers;
};

export const fetchAllBreweries = async (): Promise<
  BasicBrewery[] | undefined
> => {
  try {
    const url = `${config.apiUrl}/api/breweries/basic`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    const breweries = await response.json();
    return breweries;
  } catch (error) {
    console.log(error);
  }
};

export const fetchMostPopularBreweries = async (): Promise<
  BasicBrewery[] | undefined
> => {
  try {
    const url = `${config.apiUrl}/api/breweries/popular`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    const breweries = await response.json();
    return breweries;
  } catch (error) {
    console.log(error);
  }
};

export const fetchNewestBeer = async (): Promise<number | undefined> => {
  try {
    const url = `${config.apiUrl}/api/beers/newest`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    const data = await response.json();
    return data.lastMod;
  } catch (error) {
    console.log(error);
  }
};

export const fetchBeer = async (beer_id: number): Promise<Beer | undefined> => {
  try {
    const url = `${config.apiUrl}/api/beers/${beer_id}/?includeBrewery=true&includeStyle=true`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    if (response.status === 204) return undefined;
    const beer = await response.json();
    return beer;
  } catch (error) {
    console.log(error);
  }
};

export const fetchUserBeer = async (
  beer_id: number,
): Promise<UserBeer | undefined> => {
  try {
    const url = `${config.apiUrl}/api/userbeer/${beer_id}`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    if (response.status === 204) return undefined;
    const userBeer = await response.json();
    return userBeer;
  } catch (error) {
    console.log(error);
  }
};

export const fetchCollectionBeer = async (
  beer_id: number,
  collection_id?: number,
): Promise<CollectionBeer | undefined> => {
  if (!collection_id) return;
  try {
    const url = `${config.apiUrl}/api/collectionbeer/${collection_id}/${beer_id}`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    if (response.status === 204) return undefined;
    const collectionBeer = await response.json();
    return collectionBeer;
  } catch (error) {
    console.log(error);
  }
};

export const fetchAllCollections = async (): Promise<Collection[]> => {
  const url = `${config.apiUrl}/api/collections`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  const collections = await response.json();
  return collections;
};

export const fetchCollection = async (
  collectionId: number,
): Promise<Collection | undefined> => {
  const url = `${config.apiUrl}/api/collections/${collectionId}`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  if (response.status === 204) return undefined;
  const collection = await response.json();
  return collection;
};

export const fetchCollectionBeersByCollectionId = async (
  collectionId: number,
): Promise<CollectionBeer[]> => {
  const url = `${config.apiUrl}/api/collections/${collectionId}/beers/`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  const collectionBeers = await response.json();
  return collectionBeers;
};

export const fetchFriends = async (): Promise<Friend[]> => {
  const url = `${config.apiUrl}/api/friends/`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status === 403
        ? "authorization"
        : response.status >= 500
          ? "server"
          : "unexpected",
      "Friends could not be loaded.",
      { status: response.status },
    );
  }
  const friends = await response.json();
  return friends;
};

export const fetchAllUsers = async (): Promise<User[]> => {
  const url = `${config.apiUrl}/api/users`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status === 403
        ? "authorization"
        : response.status >= 500
          ? "server"
          : "unexpected",
      "People could not be loaded.",
      { status: response.status },
    );
  }
  const users = await response.json();
  return users;
};

export const addFriend = async (
  user2: number,
): Promise<{ pending: boolean }> => {
  const url = `${config.apiUrl}/api/friends/${user2}`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  await response.json();
  if (!response.ok && response.status !== 202) {
    throw new Error("Friend request could not be sent.");
  }
  // HTTP 202 is the existing private-account follow-request contract.
  // Do not treat it as an accepted friendship.
  return { pending: friendRequestResult(response.status) === "pending" };
};

export const removeFriend = async (user2: number): Promise<void> => {
  const url = `${config.apiUrl}/api/friends/${user2}`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status === 403
        ? "authorization"
        : response.status >= 500
          ? "server"
          : "unexpected",
      "Friend could not be removed.",
      { status: response.status },
    );
  }
};

export const fetchUserById = async (userId: number): Promise<User> => {
  const url = `${config.apiUrl}/api/users/${userId}`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  if (!response.ok) {
    const kind =
      response.status === 403
        ? "authorization"
        : response.status === 404
          ? "notFound"
          : response.status >= 500
            ? "server"
            : "unexpected";
    throw new ApiError(kind, "Profile could not be loaded.", {
      status: response.status,
    });
  }
  const user = await response.json();
  if (
    !user ||
    typeof user.id !== "number" ||
    typeof user.user_name !== "string" ||
    typeof user.private !== "boolean"
  ) {
    throw new ApiError("validation", "Profile response was incomplete.");
  }
  return user;
};

export const fetchNotifications = async (): Promise<Notification[]> => {
  const url = `${config.apiUrl}/api/notifications`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  const notifications = await response.json();
  return notifications;
};

export const fetchUserByUserName = async (userName: string): Promise<User> => {
  const url = `${config.apiUrl}/api/userbyname/${userName}`;
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
  });
  const user = await response.json();
  return user;
};

export const checkServerConnected = async () => {
  try {
    const url = `${config.apiUrl}/`;
    const response = await fetch(url);
    return response.status === 200;
  } catch (error) {
    console.log(error);
    return false;
  }
};

export const updateEmailInDB = async (email: string) => {
  try {
    const url = `${config.apiUrl}/api/users/email`;
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ email }),
    });
    const user = await response.json();
    if (user.email !== email) {
      throw new Error("Failed to update Email in db");
    }
  } catch (error) {
    console.log(error);
  }
};
