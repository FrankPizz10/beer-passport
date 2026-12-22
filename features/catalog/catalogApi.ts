import { z } from "zod";
import type { ApiClient } from "../../api/client";
import {
  basicBeerSchema,
  brewerySchema,
  categorySchema,
} from "../../api/schemas/beer";

const breweryDetailSchema = brewerySchema.extend({
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
});

export function createCatalogApi(client: ApiClient) {
  return {
    brewery: (id: number, signal?: AbortSignal) =>
      client.get(`/api/breweries/${id}`, {
        schema: breweryDetailSchema,
        signal,
      }),
    category: (id: number, signal?: AbortSignal) =>
      client.get(`/api/categories/${id}`, { schema: categorySchema, signal }),
    beers: (
      kind: "breweries" | "categories",
      id: number,
      signal?: AbortSignal,
    ) =>
      client.get(`/api/${kind}/${id}/beers`, {
        schema: basicBeerSchema.array(),
        signal,
      }),
  };
}
