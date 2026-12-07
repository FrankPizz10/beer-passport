/** Typed reads for the existing collection list, detail, and membership routes. */
import type { ApiClient } from "../../api/client";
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

    getBeerLinks(id: number, options?: { signal?: AbortSignal }) {
      return client.get<CollectionBeerResponse[]>(
        `/api/collections/${id}/beers`,
        { schema: collectionBeerSchema.array(), signal: options?.signal },
      );
    },
  };
}

export type CollectionsApi = ReturnType<typeof createCollectionsApi>;
