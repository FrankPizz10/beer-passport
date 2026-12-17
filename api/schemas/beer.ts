/**
 * Runtime schemas for beer catalog responses (P0.3).
 *
 * These validate the CURRENT backend contract (the Prisma rows the
 * server sends), not any proposed V2 shape. They use `z.looseObject`:
 * the fields the app depends on are checked, and unknown server fields
 * pass through untouched, so additive backend changes do not break the
 * client. A response missing a required field fails loudly with a
 * `validation` ApiError instead of reaching a screen with a wrong shape
 * (V1 cast `response.json()` directly to the TS types).
 *
 * Known contract note: `upc` is a string in the current database schema
 * (hub decision 002, fix F-2) while the legacy TS type in
 * `Models/SQLData.ts` still declares it `number`. The schema accepts
 * both so real responses validate; see `docs/api-and-data.md`.
 */
import { z } from "zod";

export const brewerySchema = z.looseObject({
  id: z.number(),
  name: z.string(),
});

/** Basic catalog row returned by GET /api/beers/basic. */
const lastModSchema = z.union([
  z.number(),
  // Prisma DateTime values are JSON-serialized as ISO strings. Legacy
  // clients and fixtures may still return the numeric epoch representation.
  z.iso.datetime().transform((value) => Date.parse(value)),
]);

export const basicBeerSchema = z.looseObject({
  id: z.number(),
  name: z.string(),
  last_mod: lastModSchema.optional(),
});

export type BasicBeerResponse = z.infer<typeof basicBeerSchema>;

export const categorySchema = z.looseObject({
  id: z.number(),
  cat_name: z.string(),
});

export const styleSchema = z.looseObject({
  id: z.number(),
  cat_id: z.number().nullable(),
  style_name: z.string(),
});

export const beerSchema = z.looseObject({
  id: z.number(),
  name: z.string(),
  // These columns are nullable in the server's Prisma schema. Detail
  // responses return their database nulls directly, so requiring a value
  // here rejects valid beers before BeerScreen can render them.
  brewery_id: z.number().nullable(),
  cat_id: z.number().nullable(),
  style_id: z.number().nullable(),
  abv: z.number().nullable(),
  descript: z.string().nullable(),
  // `filepath` is not part of the current Prisma beer row; accept it only
  // when an older API still sends it.
  filepath: z.string().nullable().optional(),
  // String in the current backend schema; number in some legacy rows.
  upc: z.union([z.string(), z.number()]).nullable().optional(),
  brewery: brewerySchema.nullable().optional(),
  category: categorySchema.nullable().optional(),
  style: styleSchema.nullable().optional(),
});

export type BeerResponse = z.infer<typeof beerSchema>;
export type BreweryResponse = z.infer<typeof brewerySchema>;
