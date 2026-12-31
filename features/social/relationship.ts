export type FriendStatus = "none" | "friend" | "pending" | "forbidden";

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/[\s._-]+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function classifyFriendStatus(result: unknown): FriendStatus {
  if (!Array.isArray(result)) return "none";
  return result.length > 0 ? "friend" : "none";
}

export function canViewProfileSections(status: string): boolean {
  return status === "friend";
}

export type OutgoingRequestState = "unknown" | "none" | "pending";

export function resolveFriendRelation(
  confirmedFriend: boolean,
  targetIsPrivate: boolean,
  outgoingRequest: OutgoingRequestState,
): "friend" | "none" | "pending" | "unknown" {
  if (confirmedFriend) return "friend";
  if (!targetIsPrivate) return "none";
  return outgoingRequest;
}

/** Resolve the other member of each pair only for a confirmed local profile. */
export function friendUsers(
  rows: import("../../types/models").Friend[],
  ownId: number,
): import("../../types/models").User[] {
  if (!Number.isSafeInteger(ownId) || ownId <= 0) {
    throw new Error("A confirmed profile is required.");
  }
  return rows.map((row) => {
    const otherId =
      row?.user_1 === ownId
        ? row.user_2
        : row?.user_2 === ownId
          ? row.user_1
          : undefined;
    if (
      !Number.isSafeInteger(otherId) ||
      !otherId ||
      otherId <= 0 ||
      otherId === ownId
    ) {
      throw new Error("Friendship does not include another profile.");
    }
    // The API puts the other person in user_2's nested field for either
    // direction. Older responses may still include both original relations.
    const friend = [
      row.users_friends_user_2Tousers,
      row.users_friends_user_1Tousers,
    ].find(
      (user) => user?.id === otherId && typeof user.user_name === "string",
    );
    if (!friend) throw new Error("Friend profile is unavailable.");
    return friend;
  });
}
