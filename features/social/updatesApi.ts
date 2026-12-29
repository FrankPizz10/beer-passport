import { z } from "zod";
import { api } from "../../api";

const notificationSchema = z.object({
  id: z.number().int().positive(),
  type: z.string(),
  message: z.string(),
  viewed: z.boolean(),
  updated_at: z.string().optional().nullable(),
  created_at: z.string().optional().nullable(),
});

const requestSchema = z.object({
  requester_id: z.number().int().positive(),
  requester: z.object({
    id: z.number().int().positive(),
    user_name: z.string(),
  }),
});

export type UpdateNotification = z.infer<typeof notificationSchema>;
export type FollowRequest = z.infer<typeof requestSchema>;

export function getUpdates(signal?: AbortSignal) {
  return api.get("/api/notifications", {
    schema: z.array(notificationSchema),
    signal,
  });
}

export function getIncomingRequests(signal?: AbortSignal) {
  return api.get("/api/friends/requests", {
    schema: z.array(requestSchema),
    signal,
  });
}

export function respondToRequest(id: number, action: "approve" | "decline") {
  return api.post(`/api/friends/requests/${id}/${action}`);
}

export function notificationArtwork(type: string) {
  switch (type) {
    case "BADGE_EARNED":
      return "badges" as const;
    case "NEW_FRIEND":
    case "LIKE":
      return "likes" as const;
    case "CHECK_IN":
      return "tried" as const;
    default:
      return "compass" as const;
  }
}

/** Only display a time when the server supplied a valid timestamp. */
export function relativeUpdateTime(
  date: string | null | undefined,
  now = Date.now(),
) {
  if (!date) return undefined;
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp) || timestamp > now) return undefined;
  const minutes = Math.floor((now - timestamp) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}
