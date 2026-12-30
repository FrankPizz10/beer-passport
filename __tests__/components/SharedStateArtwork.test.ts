/// <reference types="node" />
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "@jest/globals";

const directory = join(__dirname, "../../assets/heritage/shared-states");
const manifest = JSON.parse(
  readFileSync(join(directory, "manifest.json"), "utf8"),
) as {
  reuse: string[];
  assets: {
    id: string;
    variant: string;
    file: string;
    sha256: string;
    sourceSha256: string;
  }[];
};

// Checksums from the approved Drive manifest, before resizing.
const approved = [
  "a8e17be3f5c5048f180b254280c3400b75159ee79ae9bc837916b0e19f97727f",
  "2de42ffbfb31b355d3164577136cc758404f58c92511bee501cf7fa743fa4eb4",
  "edbf6eec6a6b0bf7e0d08a07b56fb3c3bc808b9f1691d080124130eb4ae40b48",
  "602ffe25161f63d53ac56ca552632c66a7e0703b7160fac97cb6202b2bc9d84c",
  "f590c65c2895ad7d7038715ee19174551aef4918fca110883529e7946ac52d71",
  "3766fe1e312b043cc89f92a459775ba570095c381411ad8416317c57ea7c12f3",
];

it("ships only the approved Shared States derivatives", () => {
  expect(manifest.reuse).toEqual(["UI-01", "UI-02", "AV-10", "BD-05"]);
  expect(manifest.assets.map((asset) => asset.sourceSha256)).toEqual(approved);
  expect(
    manifest.assets.map((asset) => `${asset.id}:${asset.variant}`),
  ).toEqual([
    "SS-01:day",
    "SS-01:night",
    "SS-02:day",
    "SS-02:night",
    "SS-03:day",
    "SS-03:night",
  ]);
  for (const asset of manifest.assets) {
    const png = readFileSync(join(directory, asset.file));
    expect(createHash("sha256").update(png).digest("hex")).toBe(asset.sha256);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([192, 192]);
    expect(png[25]).toBe(6); // RGBA
  }
});
