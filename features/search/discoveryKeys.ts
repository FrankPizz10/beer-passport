export const discoveryKeys = {
  root: ["discovery"] as const,
  browse: () => ["discovery", "browse"] as const,
  search: (query: string, categoryId?: number, styleId?: number) =>
    [
      "discovery",
      "search",
      query,
      categoryId ?? null,
      styleId ?? null,
    ] as const,
};
