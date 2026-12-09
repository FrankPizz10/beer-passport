import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { createDiscoveryApi, type DiscoverySearchInput } from "./discoveryApi";
import { discoveryKeys } from "./discoveryKeys";

const discoveryApi = createDiscoveryApi(api);
const PAGE_SIZE = 20;
const BROWSE_STALE_MS = 5 * 60_000;

export function useDiscoveryBrowse() {
  const uid = useAuthUid();
  return useQuery({
    queryKey: discoveryKeys.browse(),
    queryFn: ({ signal }) => discoveryApi.browse({ signal }),
    enabled: uid !== null,
    staleTime: BROWSE_STALE_MS,
  });
}

export function useDiscoverySearch(
  query: string,
  filters: Pick<DiscoverySearchInput, "categoryId" | "styleId">,
) {
  const uid = useAuthUid();
  const normalizedQuery = query.trim();
  const hasSearch =
    normalizedQuery.length > 0 ||
    filters.categoryId !== undefined ||
    filters.styleId !== undefined;

  return useInfiniteQuery({
    queryKey: discoveryKeys.search(
      normalizedQuery,
      filters.categoryId,
      filters.styleId,
    ),
    queryFn: ({ pageParam, signal }) =>
      discoveryApi.search(
        {
          query: normalizedQuery,
          page: pageParam,
          pageSize: PAGE_SIZE,
          ...filters,
        },
        { signal },
      ),
    enabled: uid !== null && hasSearch,
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.total_pages
        ? lastPage.pagination.page + 1
        : undefined,
  });
}
