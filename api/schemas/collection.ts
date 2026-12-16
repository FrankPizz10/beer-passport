import { z } from "zod";

/** Current server response for GET /api/collections and /api/collections/:id. */
export const collectionSchema = z.looseObject({
  id: z.number(),
  name: z.string(),
  difficulty: z.number().nullable().optional(),
  description: z.string(),
});

export type CollectionResponse = z.infer<typeof collectionSchema>;
