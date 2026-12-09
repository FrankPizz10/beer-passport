/**
 * Runtime schema for user_beers rows (P0.3): the current user's
 * tried/liked state for a beer, returned by `GET /api/userbeer/:beer_id`
 * and by the `POST /api/userbeers/` upsert. See `api/schemas/beer.ts` for
 * the validation philosophy (loose objects, required core fields).
 */
import { z } from "zod";
import { beerSchema } from "./beer";

export const userBeerSchema = z.looseObject({
  id: z.number(),
  user_id: z.number(),
  beer_id: z.number(),
  liked: z.boolean(),
  collection_id: z.number().nullable().optional(),
});

/** A user beer row as returned by the tried/liked list endpoints. Prisma's
 * `beers` relation is singular; accepting an array as well keeps the client
 * tolerant of the older API shape used by existing installations. */
export const userBeerWithBeerSchema = userBeerSchema.extend({
  beers: z
    .union([beerSchema, z.array(beerSchema)])
    .nullable()
    .optional(),
});

export type UserBeerResponse = z.infer<typeof userBeerSchema>;
export type UserBeerWithBeerResponse = z.infer<typeof userBeerWithBeerSchema>;
