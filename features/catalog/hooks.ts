import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { createCatalogApi } from "./catalogApi";
import { catalogKeys } from "./keys";

const catalog = createCatalogApi(api);
export function useCatalog(kind: "breweries" | "categories", id: number) {
  const detail = useQuery({
    queryKey: catalogKeys.detail(kind, id),
    queryFn: async ({ signal }) => {
      if (kind === "breweries") {
        const brewery = await catalog.brewery(id, signal);
        return {
          title: brewery.name,
          location: [brewery.city, brewery.state, brewery.country]
            .filter(Boolean)
            .join(", "),
        };
      }
      const category = await catalog.category(id, signal);
      return { title: category.cat_name, location: "" };
    },
  });
  const beers = useQuery({
    queryKey: catalogKeys.beers(kind, id),
    queryFn: ({ signal }) => catalog.beers(kind, id, signal),
    enabled: detail.isSuccess,
  });
  return { detail, beers };
}
