/**
 * useSearchFilter behavior tests (P0.8 regression coverage).
 *
 * The hook (features/search/useSearchFilter.ts) returns the default
 * result list while the search box is empty and the filtered list
 * otherwise. The P0.8 lint fix added `defaultResults` to the useMemo
 * dependency array; the second test pins why: when the caller
 * supplies a new default list, the hook must return it, not the
 * stale memoized one.
 */
import { afterEach, describe, expect, it } from "@jest/globals";
import { cleanup, renderHook } from "@testing-library/react-native";
import { useSearchFilter } from "../../features/search/useSearchFilter";

afterEach(cleanup);

type Item = { name: string };
const ipa: Item = { name: "Hazy IPA" };
const stout: Item = { name: "Dry Stout" };
const lager: Item = { name: "Vienna Lager" };
// Stable identities across rerenders: with fresh array literals per
// render, ANY dependency change would recompute the memo and mask a
// missing-dependency bug. The rerender test below only proves the
// defaultResults dependency if every other input keeps its identity.
const allItems: Item[] = [ipa, stout, lager];
const firstDefaults: Item[] = [stout];
const secondDefaults: Item[] = [lager, ipa];

async function renderFilter(props: {
  searchInput: string;
  initialList: Item[];
  defaultResults: Item[];
}) {
  return await renderHook(
    (p: typeof props) =>
      useSearchFilter({
        searchInput: p.searchInput,
        initialList: p.initialList,
        nameKey: "name",
        defaultResults: p.defaultResults,
      }),
    { initialProps: props },
  );
}

describe("useSearchFilter", () => {
  it("returns the default results while the search input is empty", async () => {
    const { result } = await renderFilter({
      searchInput: "",
      initialList: [ipa, stout],
      defaultResults: [stout],
    });
    expect(result.current).toEqual([stout]);
  });

  it("returns the new default results when they change (memo dependency)", async () => {
    const { result, rerender } = await renderFilter({
      searchInput: "",
      initialList: allItems,
      defaultResults: firstDefaults,
    });
    expect(result.current).toEqual([stout]);
    await rerender({
      searchInput: "",
      initialList: allItems,
      defaultResults: secondDefaults,
    });
    expect(result.current).toEqual([lager, ipa]);
  });

  it("filters case-insensitively by the name key and sorts the matches", async () => {
    const { result } = await renderFilter({
      searchInput: "a",
      initialList: [stout, lager, ipa],
      defaultResults: [],
    });
    expect(result.current.map((item) => item.name)).toEqual([
      "Hazy IPA",
      "Vienna Lager",
    ]);
  });
});
