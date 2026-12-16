import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { createBeersApi } from "../beers/api";
import { collectionKeys } from "../beers/keys";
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

/** Resolve current membership link rows into their validated beer records. */
export function useCollectionBeers(id: number) {
  const uid = useAuthUid();
  return useQuery({
    queryKey: collectionKeys.beersInCollection(id),
    queryFn: async ({ signal }) => {
      const links = await collectionsApi.getBeerLinks(id, { signal });
      return Promise.all(
        links.map(({ beer_id }) => beersApi.getBeer(beer_id, { signal })),
      );
    },
    enabled: uid !== null,
  });
}
