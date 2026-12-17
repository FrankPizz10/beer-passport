import { describe, expect, it } from "@jest/globals";
import { basicBeerSchema } from "../../api/schemas/beer";

describe("basicBeerSchema last_mod API boundary", () => {
  it("normalizes the backend's serialized Prisma timestamp", () => {
    const result = basicBeerSchema
      .array()
      .parse([
        { id: 17, name: "Harbor Ale", last_mod: "2026-12-16T12:34:56.000Z" },
      ]);

    expect(result[0]?.last_mod).toBe(Date.parse("2026-12-16T12:34:56.000Z"));
  });

  it("preserves valid legacy numeric timestamps and omitted timestamps", () => {
    expect(
      basicBeerSchema.array().parse([
        { id: 17, name: "Harbor Ale", last_mod: 1_765_891_200_000 },
        { id: 18, name: "Coastal Porter" },
      ]),
    ).toEqual([
      { id: 17, name: "Harbor Ale", last_mod: 1_765_891_200_000 },
      { id: 18, name: "Coastal Porter" },
    ]);
  });

  it.each(["not-a-date", "2026-02-30T12:00:00.000Z", null, {}, true])(
    "rejects malformed last_mod values: %p",
    (last_mod) => {
      expect(() =>
        basicBeerSchema.parse({ id: 17, name: "Harbor Ale", last_mod }),
      ).toThrow();
    },
  );
});
