import { useIsFocused } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";

const unreadSchema = z.object({
  unViewedCount: z.number().int().nonnegative(),
  unViewedIds: z.array(z.number().int().positive()).optional(),
});

export type UnreadNotifications = z.infer<typeof unreadSchema>;

export const notificationKeys = {
  list: (uid: string) => ["user", uid, "notifications", "list"] as const,
  unread: (uid: string) => ["user", uid, "notifications", "unread"] as const,
};

export function useUnreadNotifications() {
  const uid = useAuthUid();
  const isFocused = useIsFocused();

  return useQuery({
    queryKey: notificationKeys.unread(uid ?? "signed-out"),
    enabled: uid !== null && isFocused,
    queryFn: ({ signal }) =>
      api.get("/api/notifications/unviewed", { schema: unreadSchema, signal }),
  });
}

export async function markNotificationsViewed(notificationIds: number[]) {
  if (notificationIds.length > 0) {
    await api.post("/api/notifications/view", { body: { notificationIds } });
  }
}
