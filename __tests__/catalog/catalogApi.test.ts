import { expect, it, jest } from "@jest/globals";
import { ApiClient } from "../../api/client";
import { createCatalogApi } from "../../features/catalog/catalogApi";

function setup(body: unknown, status = 200, token: string | null = "test") {
  const fetchFn = jest.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
  const client = new ApiClient({
    baseUrl: "https://example.test",
    fetchFn: fetchFn as typeof fetch,
    auth: { getIdToken: async () => token, getCurrentUserId: () => "user" },
  });
  return { catalog: createCatalogApi(client), fetchFn };
}
it("validates detail and beer list independently", async () => {
  const { catalog } = setup([{ id: 4, name: "Ale" }]);
  await expect(catalog.beers("categories", 1)).resolves.toEqual([
    { id: 4, name: "Ale" },
  ]);
  await expect(catalog.category(1)).rejects.toMatchObject({
    kind: "validation",
  });
});
it("surfaces missing detail and malformed lists", async () => {
  await expect(setup({}, 404).catalog.brewery(1)).rejects.toMatchObject({
    kind: "notFound",
  });
  await expect(setup({}, 404).catalog.category(1)).rejects.toMatchObject({
    kind: "notFound",
  });
  await expect(
    setup([{ id: "wrong" }]).catalog.beers("breweries", 1),
  ).rejects.toMatchObject({ kind: "validation" });
});
it("does not send an unauthenticated request", async () => {
  const { catalog, fetchFn } = setup({}, 200, null);
  await expect(catalog.category(1)).rejects.toMatchObject({
    kind: "authentication",
  });
  expect(fetchFn).not.toHaveBeenCalled();
});
