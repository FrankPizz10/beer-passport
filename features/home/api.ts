/**
 * Home summary endpoints on the shared typed client.
 *
 * These are the existing aggregate contracts used by the V1 home
 * screen. This moves their transport behind the API boundary without
 * changing paths or payloads.
 */
import { z } from "zod";
import type { ApiClient } from "../../api/client";

export const userBeerCountsSchema = z.object({
  likedBeersCount: z.number().int().nonnegative(),
  triedBeersCount: z.number().int().nonnegative(),
});

export const completedBadgeCountSchema = z.object({
  badgeCount: z.number().int().nonnegative(),
});

export const pushTokenUpdateSchema = z.object({ message: z.string() });

export type UserBeerCounts = z.infer<typeof userBeerCountsSchema>;
export type CompletedBadgeCount = z.infer<typeof completedBadgeCountSchema>;

export function createHomeApi(client: ApiClient) {
  return {
    getUserBeerCounts(options?: { signal?: AbortSignal }) {
      return client.get<UserBeerCounts>("/api/userbeers/count", {
        schema: userBeerCountsSchema,
        signal: options?.signal,
      });
    },
    getCompletedBadgeCount(options?: { signal?: AbortSignal }) {
      return client.get<CompletedBadgeCount>("/api/userbadges/completedcount", {
        schema: completedBadgeCountSchema,
        signal: options?.signal,
      });
    },
    registerPushToken(pushToken: string) {
      return client.post<{ message: string }>("/api/notification-token", {
        body: { pushToken },
        schema: pushTokenUpdateSchema,
      });
    },
  };
}

export type HomeApi = ReturnType<typeof createHomeApi>;
