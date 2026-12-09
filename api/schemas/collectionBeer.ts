import { z } from "zod";

/** Link rows returned by GET /api/collections/:id/beers. */
export const collectionBeerSchema = z.looseObject({
  id: z.number(),
  collection_id: z.number(),
  beer_id: z.number(),
});

export type CollectionBeerResponse = z.infer<typeof collectionBeerSchema>;
