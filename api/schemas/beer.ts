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

export const categorySchema = z.looseObject({
  id: z.number(),
  cat_name: z.string(),
});

export const styleSchema = z.looseObject({
  id: z.number(),
  cat_id: z.number(),
  style_name: z.string(),
});

export const beerSchema = z.looseObject({
  id: z.number(),
  name: z.string(),
  brewery_id: z.number(),
  cat_id: z.number(),
  style_id: z.number(),
  abv: z.number(),
  descript: z.string(),
  filepath: z.string(),
  // String in the current backend schema; number in some legacy rows.
  upc: z.union([z.string(), z.number()]).optional(),
  brewery: brewerySchema.optional(),
  category: categorySchema.optional(),
  style: styleSchema.optional(),
});

export type BeerResponse = z.infer<typeof beerSchema>;
export type BreweryResponse = z.infer<typeof brewerySchema>;
