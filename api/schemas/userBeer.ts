/**
 * Runtime schema for user_beers rows (P0.3): the current user's
 * tried/liked state for a beer, returned by `GET /api/userbeer/:beer_id`
 * and by the `POST /api/userbeers/` upsert. See `api/schemas/beer.ts` for
 * the validation philosophy (loose objects, required core fields).
 */
import { z } from "zod";

export const userBeerSchema = z.looseObject({
  id: z.number(),
  user_id: z.number(),
  beer_id: z.number(),
  liked: z.boolean(),
  collection_id: z.number().nullable().optional(),
});

export type UserBeerResponse = z.infer<typeof userBeerSchema>;
