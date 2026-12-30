import { useQueries } from "@tanstack/react-query";
import { beersApi } from "../beers/hooks";
import { beerKeys } from "../beers/keys";
import type { BasicBeerResponse } from "../../api/schemas/beer";

/** The category feed is sparse. Reuse detail queries for missing labels and
 * one representative per style when the feed already supplies style IDs. */
export function useCatalogRows(beers: readonly BasicBeerResponse[]) {
  const representatives = new Map<number, number>();
  const requested = new Set<number>();
  for (const beer of beers) {
    const styleId =
      typeof beer.style_id === "number" ? beer.style_id : undefined;
    if (styleId !== undefined && !representatives.has(styleId)) {
      representatives.set(styleId, beer.id);
      requested.add(beer.id);
    }
    if (beer.style_id === undefined || beer.abv === undefined)
      requested.add(beer.id);
  }
  const ids = [...requested];
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: beerKeys.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        beersApi.getBeer(id, { signal }),
      staleTime: 5 * 60_000,
    })),
  });
  const details = new Map(ids.map((id, index) => [id, queries[index]?.data]));
  const styles = new Map<number, string>();
  for (const detail of details.values()) {
    if (detail?.style && detail.style.id === detail.style_id) {
      styles.set(detail.style.id, detail.style.style_name);
    }
  }
  return beers.map((beer) => {
    const detail = details.get(beer.id);
    const styleId =
      detail?.style_id ??
      (typeof beer.style_id === "number" ? beer.style_id : null);
    const abv = detail?.abv ?? (typeof beer.abv === "number" ? beer.abv : null);
    return {
      id: beer.id,
      name: beer.name,
      brewery: detail?.brewery?.name,
      styleId,
      style: styleId === null ? undefined : styles.get(styleId),
      abv: abv !== null && Number.isFinite(abv) ? abv : undefined,
    };
  });
}
