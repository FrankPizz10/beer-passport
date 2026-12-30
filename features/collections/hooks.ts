import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { createBeersApi } from "../beers/api";
import { beerKeys, collectionKeys } from "../beers/keys";
import { createCollectionsApi } from "./api";

const collectionsApi = createCollectionsApi(api);
const beersApi = createBeersApi(api);

export function useCollections(enabled = true) {
  const uid = useAuthUid();
  return useQuery({
    queryKey: collectionKeys.list(),
    queryFn: ({ signal }) => collectionsApi.getCollections({ signal }),
    enabled: enabled && uid !== null,
  });
}

export function useCollection(id: number) {
  const uid = useAuthUid();
  return useQuery({
    queryKey: collectionKeys.detail(id),
    queryFn: ({ signal }) => collectionsApi.getCollection(id, { signal }),
    enabled: uid !== null,
  });
}

/** Join membership links to the cached, validated basic catalog rows. */
export function useCollectionBeers(id: number) {
  const uid = useAuthUid();
  const enabled = uid !== null;
  const memberships = useQuery({
    queryKey: collectionKeys.beersInCollection(id),
    queryFn: ({ signal }) => collectionsApi.getBeerLinks(id, { signal }),
    enabled,
  });
  const catalog = useQuery({
    queryKey: beerKeys.basicCatalog(),
    queryFn: ({ signal }) => beersApi.getBasicCatalog({ signal }),
    enabled,
  });
  const catalogById = new Map(
    (catalog.data ?? []).map((beer) => [beer.id, beer]),
  );
  const data = memberships.data?.map((membership) => ({
    ...membership,
    beer: catalogById.get(membership.beer_id) ?? null,
  }));

  return {
    data: memberships.isSuccess && catalog.isSuccess ? data : undefined,
    isPending: memberships.isPending || catalog.isPending,
    isError: memberships.isError || catalog.isError,
    isPaused: memberships.isPaused || catalog.isPaused,
    refetch: () => Promise.all([memberships.refetch(), catalog.refetch()]),
  };
}

/** Catalog membership is independent of the personal badge response. */
export function useCollectionMemberships(ids: readonly number[]) {
  const uid = useAuthUid();
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: collectionKeys.beersInCollection(id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        collectionsApi.getBeerLinks(id, { signal }),
      enabled: uid !== null,
      staleTime: 5 * 60_000,
    })),
  });
  return new Map(
    ids.flatMap((id, index) => {
      const query = queries[index];
      return query?.isSuccess ? [[id, query.data] as const] : [];
    }),
  );
}
