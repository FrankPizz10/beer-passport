import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { createBeersApi } from "../beers/api";
import { beerKeys, collectionKeys } from "../beers/keys";
import { createCollectionsApi } from "./api";
import type { CollectionBeerResponse } from "../../api/schemas/collectionBeer";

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

/** Join membership links to the cached, validated catalog rows. */
export function useCollectionBeers(id: number) {
  const uid = useAuthUid();
  const enabled = uid !== null;
  const memberships = useQuery({
    queryKey: collectionKeys.beersInCollection(id),
    queryFn: ({ signal }) => collectionsApi.getBeerLinks(id, { signal }),
    enabled,
  });
  const catalog = useQuery({
    queryKey: beerKeys.catalog(),
    queryFn: ({ signal }) => beersApi.getCatalog({ signal }),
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
    data:
      memberships.data !== undefined && catalog.data !== undefined
        ? data
        : undefined,
    isPending: memberships.isPending || catalog.isPending,
    isFetching: memberships.isFetching || catalog.isFetching,
    isError: memberships.isError || catalog.isError,
    isPaused: memberships.isPaused || catalog.isPaused,
    refetch: () => Promise.all([memberships.refetch(), catalog.refetch()]),
  };
}

/** Catalog membership is independent of the personal badge response. */
export type MembershipState =
  | { kind: "ready"; data: CollectionBeerResponse[] }
  | { kind: "loading" | "unavailable" };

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
  const states = new Map<number, MembershipState>(
    ids.map((id, index): [number, MembershipState] => {
      const query = queries[index];
      if (
        query?.isSuccess &&
        !query.isPaused &&
        !query.isError &&
        !query.isFetching
      ) {
        return [id, { kind: "ready" as const, data: query.data }];
      }
      return [
        id,
        {
          kind:
            query?.isError || query?.isPaused
              ? ("unavailable" as const)
              : ("loading" as const),
        },
      ];
    }),
  );
  return {
    states,
    retry: () =>
      Promise.all(
        queries
          .filter((query) => query.isError || query.isPaused)
          .map((query) => query.refetch({ cancelRefetch: false })),
      ),
  };
}
