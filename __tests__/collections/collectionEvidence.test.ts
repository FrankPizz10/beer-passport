import { describe, expect, it, jest } from "@jest/globals";
import type { ApiClient } from "../../api/client";
import type { BeerResponse } from "../../api/schemas/beer";
import type { UserBeerWithBeerResponse } from "../../api/schemas/userBeer";
import { createCollectionsApi } from "../../features/collections/api";
import { confirmedTriedIds } from "../../features/collections/useCollectionTried";
import { styleRepresentatives } from "../../features/collections/useCollectionLabels";
import {
  collectionCounts,
  collectionStatus,
} from "../../features/collections/presentation";

jest.mock("../../api", () => ({ api: {} }));
jest.mock("../../api/auth", () => ({ useAuthUid: () => null }));
jest.mock("../../auth/AuthContext", () => ({ useAuthContext: () => ({}) }));
jest.mock("../../features/beers/hooks", () => ({ beersApi: {} }));

const beer: BeerResponse = {
  id: 17,
  name: "Harbor Ale",
  brewery_id: 3,
  style_id: 5,
  cat_id: 2,
  abv: null,
  descript: null,
};
const row: UserBeerWithBeerResponse = {
  id: 1,
  user_id: 20,
  beer_id: 17,
  liked: false,
  beers: beer,
};

describe("collection activity evidence", () => {
  it("accepts a complete empty history and matching rows", () => {
    expect(confirmedTriedIds([], 20)?.size).toBe(0);
    expect(confirmedTriedIds([row], 20)?.has(17)).toBe(true);
  });
  it("keeps the entire history unknown for missing, mismatched or duplicate rows", () => {
    for (const rows of [
      [{ ...row, beers: null }],
      [{ ...row, beers: undefined }],
      [{ ...row, beers: { ...beer, id: 99 } }],
      [{ ...row, beers: [beer, beer] }],
      [{ ...row, user_id: 21 }],
      [row, row],
    ]) {
      const ids = confirmedTriedIds(rows, 20);
      expect(ids).toBeUndefined();
      expect(collectionCounts([{ beer_id: 17 }], ids)?.tried).toBeUndefined();
    }
    expect(confirmedTriedIds(undefined, 20)).toBeUndefined();
    expect(confirmedTriedIds([], undefined)).toBeUndefined();
  });
  it("keeps earned status independent of current activity", () => {
    expect(collectionStatus({ earned: true, progress: 0.5 }, true)).toEqual({
      kind: "completed",
    });
    expect(
      collectionCounts(
        [{ beer_id: 17 }, { beer_id: 18 }],
        confirmedTriedIds([row], 20),
      ),
    ).toEqual({ total: 2, tried: 1 });
    expect(collectionStatus({ earned: true, progress: 1 }, false)).toEqual({
      kind: "unknown",
    });
  });
});

it("rejects mismatched and duplicate membership instead of treating it as empty", async () => {
  const get = jest.fn<() => Promise<unknown>>();
  const api = createCollectionsApi({ get } as unknown as ApiClient);
  get.mockResolvedValueOnce([{ id: 1, collection_id: 9, beer_id: 17 }]);
  await expect(api.getBeerLinks(4)).rejects.toMatchObject({
    kind: "validation",
  });
  get.mockResolvedValueOnce([
    { id: 1, collection_id: 4, beer_id: 17 },
    { id: 2, collection_id: 4, beer_id: 17 },
  ]);
  await expect(api.getBeerLinks(4)).rejects.toMatchObject({
    kind: "validation",
  });
});

it("shares a style lookup and prefers an already cached representative", () => {
  const second = { ...beer, id: 18 };
  const third = { ...beer, id: 19, style_id: null };
  expect(
    styleRepresentatives([beer, second, third], (id) =>
      id === 18
        ? { ...second, style: { id: 5, cat_id: 2, style_name: "Ale" } }
        : undefined,
    ),
  ).toEqual([[5, 18]]);
});
