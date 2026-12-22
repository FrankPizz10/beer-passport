export const catalogKeys = {
  detail: (kind: "breweries" | "categories", id: number) =>
    ["catalog", kind, id, "detail"] as const,
  beers: (kind: "breweries" | "categories", id: number) =>
    ["catalog", kind, id, "beers"] as const,
};
