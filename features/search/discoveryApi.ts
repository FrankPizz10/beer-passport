import type { ApiClient } from "../../api/client";
import {
  discoveryBrowseSchema,
  discoverySearchSchema,
} from "../../api/schemas/discovery";

export interface DiscoverySearchInput {
  query: string;
  page: number;
  pageSize?: number;
  categoryId?: number;
  styleId?: number;
  breweryId?: number;
}

export function createDiscoveryApi(client: ApiClient) {
  return {
    search(input: DiscoverySearchInput, options?: { signal?: AbortSignal }) {
      return client.get("/api/v1/discovery/search", {
        query: {
          q: input.query,
          page: input.page,
          page_size: input.pageSize ?? 20,
          category_id: input.categoryId,
          style_id: input.styleId,
          brewery_id: input.breweryId,
        },
        schema: discoverySearchSchema,
        signal: options?.signal,
      });
    },
    browse(options?: { signal?: AbortSignal }) {
      return client.get("/api/v1/discovery/browse", {
        schema: discoveryBrowseSchema,
        signal: options?.signal,
      });
    },
  };
}
