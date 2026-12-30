import { useRef } from "react";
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
  const details = new Map(
    ids.flatMap((id, index) => {
      const detail = queries[index]?.data;
      return detail?.id === id ? [[id, detail] as const] : [];
    }),
  );
  const styles = new Map<number, string>();
  for (const detail of details.values()) {
    if (
      detail.style &&
      detail.style.id === detail.style_id &&
      detail.style.style_name.trim()
    ) {
      styles.set(detail.style.id, detail.style.style_name);
    }
  }
  const rows = beers.map((beer) => {
    const detail = details.get(beer.id);
    const styleId = detail
      ? detail.style_id
      : typeof beer.style_id === "number"
        ? beer.style_id
        : null;
    const styleKnown =
      !!detail || beer.style_id === null || typeof beer.style_id === "number";
    const abv = detail
      ? detail.abv
      : typeof beer.abv === "number"
        ? beer.abv
        : null;
    return {
      id: beer.id,
      name: beer.name,
      brewery: detail?.brewery?.name,
      styleId,
      style: styleId === null ? undefined : styles.get(styleId),
      styleKnown: styleKnown && (styleId === null || styles.has(styleId)),
      abv: abv !== null && Number.isFinite(abv) ? abv : undefined,
    };
  });
  const loading = queries.some((query) => query.isFetching);
  const invalid = (index: number) =>
    !!queries[index]?.data && queries[index].data?.id !== ids[index];
  const failed = queries.some(
    (query, index) => query.isError || query.isPaused || invalid(index),
  );
  const incomplete = rows.some((row) => !row.styleKnown);
  // A successful response can still lack a requested style label or have a
  // mismatched ID. Retry its representative as well as failed reads.
  const unresolvedIds = new Set<number>();
  for (const row of rows) {
    if (!row.styleKnown) {
      unresolvedIds.add(
        row.styleId === null
          ? row.id
          : (representatives.get(row.styleId) ?? row.id),
      );
    }
  }
  const retryable = queries.filter(
    (query, index) =>
      query.isError ||
      query.isPaused ||
      invalid(index) ||
      unresolvedIds.has(ids[index]),
  );
  const retrying = useRef(false);
  const retry = async () => {
    if (retrying.current || loading || !retryable.length) return;
    retrying.current = true;
    try {
      await Promise.all(
        retryable.map((query) => query.refetch({ cancelRefetch: false })),
      );
    } finally {
      retrying.current = false;
    }
  };
  return {
    rows,
    stylesComplete: !incomplete,
    loading,
    failed,
    canRetry: retryable.length > 0 && !loading,
    retry,
  };
}
