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
