/** Typed reads for the existing collection list, detail, and membership routes. */
import type { ApiClient } from "../../api/client";
import { ApiError } from "../../api/errors";
import {
  collectionBeerSchema,
  type CollectionBeerResponse,
} from "../../api/schemas/collectionBeer";
import {
  collectionSchema,
  type CollectionResponse,
} from "../../api/schemas/collection";

export function createCollectionsApi(client: ApiClient) {
  return {
    getCollections(options?: { signal?: AbortSignal }) {
      return client.get<CollectionResponse[]>("/api/collections", {
        schema: collectionSchema.array(),
        signal: options?.signal,
      });
    },

    getCollection(id: number, options?: { signal?: AbortSignal }) {
      return client.get<CollectionResponse>(`/api/collections/${id}`, {
        schema: collectionSchema,
        signal: options?.signal,
      });
    },

    async getBeerLinks(id: number, options?: { signal?: AbortSignal }) {
      const links = await client.get<CollectionBeerResponse[]>(
        `/api/collections/${id}/beers`,
        { schema: collectionBeerSchema.array(), signal: options?.signal },
      );
      const beerIds = new Set<number>();
      for (const link of links) {
        if (
          link.collection_id !== id ||
          !Number.isSafeInteger(link.beer_id) ||
          link.beer_id <= 0 ||
          beerIds.has(link.beer_id)
        ) {
          throw new ApiError("validation", "Invalid collection membership");
        }
        beerIds.add(link.beer_id);
      }
      return links;
    },
  };
}

export type CollectionsApi = ReturnType<typeof createCollectionsApi>;
