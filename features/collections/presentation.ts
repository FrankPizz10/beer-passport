import type { UserBadgeResponse } from "../../api/schemas/userBadge";

export type CollectionStatus =
  | { kind: "unknown" }
  | { kind: "notStarted" }
  | { kind: "inProgress"; percent: number }
  | { kind: "completed" };

export function collectionStatus(
  badge: Pick<UserBadgeResponse, "earned" | "progress"> | undefined,
  readConfirmed: boolean,
): CollectionStatus {
  if (!readConfirmed) return { kind: "unknown" };
  if (!badge) return { kind: "notStarted" };
  if (badge.earned) return { kind: "completed" };
  if (
    !Number.isFinite(badge.progress) ||
    badge.progress < 0 ||
    badge.progress > 1
  )
    return { kind: "unknown" };
  if (badge.progress === 0) return { kind: "notStarted" };
  return {
    kind: "inProgress",
    percent: Math.min(99, Math.round(badge.progress * 100)),
  };
}

export function collectionCounts(
  membership: readonly { beer_id: number }[] | undefined,
  triedIds: ReadonlySet<number> | undefined,
) {
  if (!membership) return undefined;
  const ids = new Set(membership.map(({ beer_id }) => beer_id));
  return {
    total: ids.size,
    tried: triedIds
      ? [...ids].filter((id) => triedIds.has(id)).length
      : undefined,
  };
}
