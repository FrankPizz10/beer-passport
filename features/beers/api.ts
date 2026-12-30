/**
 * Beer domain endpoints on the typed API client (P0.3).
 *
 * These functions target the CURRENT backend contract exactly as the
 * legacy code called it (same paths, same query parameters, same request
 * body) — the migration changes the transport, never the contract. See
 * the endpoint inventory and discrepancy list in `docs/api-and-data.md`.
 *
 * The factory takes the client as a parameter so tests can inject a
 * mock-transport client; app code uses the wired instance from
 * `features/beers/hooks.ts`.
 */
import type { ApiClient } from "../../api/client";
import { isApiErrorKind } from "../../api/errors";
import {
  basicBeerSchema,
  beerSchema,
  brewerySchema,
  categorySchema,
  type BasicBeerResponse,
  type BeerResponse,
} from "../../api/schemas/beer";
import { collectionBeerSchema } from "../../api/schemas/collectionBeer";
import {
  userBeerSchema,
  type UserBeerResponse,
} from "../../api/schemas/userBeer";

export interface SetUserBeerInput {
  beerId: number;
  liked: boolean;
  /**
   * Preserved from the legacy request shape. NOTE: the current backend
   * route ignores `collection_id` (its upsert takes beer_id + liked
   * only). The adapter accepts the optional field for legacy callers.
   * See `docs/api-and-data.md`.
   */
  collectionId?: number;
}

export function createBeersApi(client: ApiClient) {
  return {
    getCatalog(options?: { signal?: AbortSignal }) {
      return client.get<BeerResponse[]>("/api/beers", {
        schema: beerSchema.array(),
        signal: options?.signal,
      });
    },
    getBreweryNames(options?: { signal?: AbortSignal }) {
      return client.get("/api/breweries/basic", {
        schema: brewerySchema.array(),
        signal: options?.signal,
      });
    },
    getCategoryNames(options?: { signal?: AbortSignal }) {
      return client.get("/api/categories", {
        schema: categorySchema.array(),
        signal: options?.signal,
      });
    },
    getBasicCatalog(options?: { signal?: AbortSignal }) {
      return client.get<BasicBeerResponse[]>("/api/beers/basic", {
        schema: basicBeerSchema.array(),
        signal: options?.signal,
      });
    },

    getCollectionMemberships(
      beerId: number,
      options?: { signal?: AbortSignal },
    ) {
      return client.get(`/api/beers/${beerId}/collections/`, {
        schema: collectionBeerSchema.array(),
        signal: options?.signal,
      });
    },

    /**
     * GET /api/beers/:id?includeBrewery=true&includeStyle=true
     * The catalog beer detail the Beer screen renders. A missing beer is
     * the backend's 404 `{ Error: "Beer not found" }`, surfaced as a
     * `notFound` ApiError.
     */
    async getBeer(
      beerId: number,
      options?: { signal?: AbortSignal },
    ): Promise<BeerResponse> {
      return client.get<BeerResponse>(`/api/beers/${beerId}`, {
        query: { includeBrewery: true, includeStyle: true },
        schema: beerSchema,
        signal: options?.signal,
      });
    },

    /**
     * GET /api/userbeer/:beer_id — the current user's tried/liked row
     * for a beer. "Not tried yet" is a normal state, not an error: the
     * backend's 404 is mapped to `null` here (and only here — every other
     * failure propagates as its typed ApiError).
     */
    async getUserBeer(
      beerId: number,
      options?: { signal?: AbortSignal },
    ): Promise<UserBeerResponse | null> {
      try {
        return await client.get<UserBeerResponse>(`/api/userbeer/${beerId}`, {
          schema: userBeerSchema,
          signal: options?.signal,
        });
      } catch (error) {
        if (isApiErrorKind(error, "notFound")) return null;
        throw error;
      }
    },

    /**
     * POST /api/userbeers/ — the Tried/Liked logging operation (the
     * backend's update-or-create upsert). Because the server operation is
     * an upsert, it is idempotent in effect, so the request opts into the
     * client's single 401-refresh retry. The response is the
     * server-authoritative user_beers row; badges/stamps/completion are
     * computed server-side from this state and are never fabricated
     * client-side (see `features/beers/mutations.ts`).
     */
    async setUserBeer(
      input: SetUserBeerInput,
      options?: { signal?: AbortSignal },
    ): Promise<UserBeerResponse> {
      return client.post<UserBeerResponse>(`/api/userbeers/`, {
        body: {
          beer_id: input.beerId,
          liked: input.liked,
          collection_id: input.collectionId,
        },
        schema: userBeerSchema,
        retryOnAuthRefresh: true,
        signal: options?.signal,
      });
    },

    /**
     * DELETE /api/userbeers/:beer_id — remove the tried/liked row
     * ("un-try"). Resolves with the deleted row when the server returns
     * one; the response body is not schema-validated because the legacy
     * caller never consumed it and some paths return no body.
     */
    async removeUserBeer(
      beerId: number,
      options?: { signal?: AbortSignal },
    ): Promise<unknown> {
      return client.delete<unknown>(`/api/userbeers/${beerId}`, {
        signal: options?.signal,
      });
    },
  };
}

export type BeersApi = ReturnType<typeof createBeersApi>;
