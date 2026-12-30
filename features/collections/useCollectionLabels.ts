import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BeerResponse } from "../../api/schemas/beer";
import { beersApi } from "../beers/hooks";
import { beerKeys } from "../beers/keys";

/** The catalog and name lists are shared reads. The API has no public style
 * list, so fetch one representative beer per distinct style for its label. */
export function styleRepresentatives(
  beers: readonly BeerResponse[],
  cached: (id: number) => BeerResponse | undefined = () => undefined,
) {
  const representatives = new Map<number, number>();
  for (const beer of beers) {
    if (beer.style_id !== null) {
      const previous = representatives.get(beer.style_id);
      if (
        previous === undefined ||
        (cached(beer.id)?.style?.id === beer.style_id &&
          cached(previous)?.style?.id !== beer.style_id)
      ) {
        representatives.set(beer.style_id, beer.id);
      }
    }
  }
  return [...representatives.entries()];
}

export function useCollectionLabels(beers: readonly BeerResponse[]) {
  const client = useQueryClient();
  const representatives = styleRepresentatives(beers, (id) =>
    client.getQueryData<BeerResponse>(beerKeys.detail(id)),
  );
  const styles = useQueries({
    queries: representatives.map(([, id]) => ({
      queryKey: beerKeys.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        beersApi.getBeer(id, { signal }),
      staleTime: 5 * 60_000,
    })),
  });
  const breweries = useQuery({
    queryKey: beerKeys.breweryNames(),
    queryFn: ({ signal }) => beersApi.getBreweryNames({ signal }),
    enabled: beers.some(({ brewery_id }) => brewery_id !== null),
    staleTime: 5 * 60_000,
  });
  const categories = useQuery({
    queryKey: beerKeys.categoryNames(),
    queryFn: ({ signal }) => beersApi.getCategoryNames({ signal }),
    enabled: beers.some(({ cat_id }) => cat_id !== null),
    staleTime: 5 * 60_000,
  });
  const styleNames = new Map<number, string>();
  representatives.forEach(([id], index) => {
    const style = styles[index]?.data?.style;
    if (style?.id === id) styleNames.set(id, style.style_name);
  });
  const breweryNames = new Map(
    breweries.data?.map(({ id, name }) => [id, name]),
  );
  const categoryNames = new Map(
    categories.data?.map(({ id, cat_name }) => [id, cat_name]),
  );
  return new Map(
    beers.map((beer) => [
      beer.id,
      [
        beer.brewery?.name ??
          (beer.brewery_id === null
            ? undefined
            : breweryNames.get(beer.brewery_id)),
        beer.style?.style_name ??
          (beer.style_id === null
            ? undefined
            : styleNames.get(beer.style_id)) ??
          (beer.cat_id === null ? undefined : categoryNames.get(beer.cat_id)),
      ]
        .filter(Boolean)
        .join(" · "),
    ]),
  );
}
