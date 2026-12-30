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
    if (row.user_1 === ownId && row.user_2 !== ownId) {
      return row.users_friends_user_2Tousers;
    }
    if (row.user_2 === ownId && row.user_1 !== ownId) {
      return row.users_friends_user_1Tousers;
    }
    throw new Error("Friendship does not include the current profile.");
  });
}
