import { z } from "zod";

const namedShelfItemSchema = z.object({
  id: z.number().nullable(),
  name: z.string(),
  beer_count: z.number().int().nonnegative(),
});

export const beverageSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  brewery: z.object({ id: z.number(), name: z.string() }).nullable(),
  style: z.object({ id: z.number(), name: z.string() }).nullable(),
  category: z.object({ id: z.number(), name: z.string() }).nullable(),
  abv: z.number().nullable(),
  // The server may return an approved absolute URL or a storage key while
  // image hosting is being reconciled. Screens only render HTTP(S) sources.
  image_url: z.string().nullable(),
  image_kind: z.enum(["product", "category", "initials"]),
});

export const discoverySearchSchema = z.object({
  results: z.array(beverageSummarySchema),
  pagination: z.object({
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    total_results: z.number().int().nonnegative(),
    total_pages: z.number().int().nonnegative(),
  }),
});

const breweryShelfSchema = z.object({
  id: z.literal("popular_breweries"),
  title: z.string(),
  kind: z.literal("brewery"),
  items: z.array(namedShelfItemSchema),
});
const styleShelfSchema = z.object({
  id: z.literal("styles_to_explore"),
  title: z.string(),
  kind: z.literal("style"),
  items: z.array(namedShelfItemSchema),
});
const categoryShelfSchema = z.object({
  id: z.literal("by_category"),
  title: z.string(),
  kind: z.literal("category"),
  items: z.array(namedShelfItemSchema),
});
const newestShelfSchema = z.object({
  id: z.literal("newest_additions"),
  title: z.string(),
  kind: z.literal("beverage"),
  items: z.array(beverageSummarySchema),
});

export const discoveryBrowseSchema = z.object({
  shelves: z.array(
    z.discriminatedUnion("id", [
      breweryShelfSchema,
      styleShelfSchema,
      categoryShelfSchema,
      newestShelfSchema,
    ]),
  ),
});

export type BeverageSummary = z.infer<typeof beverageSummarySchema>;
export type DiscoverySearch = z.infer<typeof discoverySearchSchema>;
export type DiscoveryBrowse = z.infer<typeof discoveryBrowseSchema>;
export type DiscoveryShelf = DiscoveryBrowse["shelves"][number];
export type BreweryShelf = z.infer<typeof breweryShelfSchema>;
export type StyleShelf = z.infer<typeof styleShelfSchema>;
