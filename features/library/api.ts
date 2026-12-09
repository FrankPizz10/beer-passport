/** Typed reads for passport and profile activity, preserving the current
 * backend routes and response shapes. */
import type { ApiClient } from "../../api/client";
import {
  userBeerWithBeerSchema,
  type UserBeerWithBeerResponse,
} from "../../api/schemas/userBeer";
import {
  userBadgesSchema,
  type UserBadgeResponse,
} from "../../api/schemas/userBadge";

export function createLibraryApi(client: ApiClient) {
  return {
    async getUserBeers(
      userId: number,
      kind: "tried" | "liked",
      options?: { signal?: AbortSignal },
    ): Promise<UserBeerWithBeerResponse[]> {
      const endpoint = kind === "tried" ? "triedbeers" : "likedbeers";
      const rows = await client.get<UserBeerWithBeerResponse[]>(
        `/api/${endpoint}/${userId}`,
        { schema: userBeerWithBeerSchema.array(), signal: options?.signal },
      );
      return rows;
    },

    async getUserBadges(
      userId?: number,
      options?: { signal?: AbortSignal },
    ): Promise<UserBadgeResponse[]> {
      const path =
        userId === undefined ? "/api/userbadges/" : `/api/userbadges/${userId}`;
      return client.get<UserBadgeResponse[]>(path, {
        schema: userBadgesSchema,
        signal: options?.signal,
      });
    },
  };
}

export type LibraryApi = ReturnType<typeof createLibraryApi>;
