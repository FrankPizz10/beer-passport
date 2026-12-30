import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const tmp = mkdtempSync(path.join(tmpdir(), "ios-verify-test-"));
const root = process.cwd();
const fixture = path.join(root, ".expo", "verify-test-input");
try {
  mkdirSync(path.join(tmp, "bin"));
  mkdirSync(path.dirname(fixture), { recursive: true });
  writeFileSync(fixture, "first");
  const mocks = {
    bash: `printf '{"authenticatedReuseReady":true,"verifiedMetroMode":"test","verifiedMetroAccount":"alex","verifiedMetroConfigFingerprint":"%s","checks":[{"name":"metro_mode","detail":"test alex"}]}\n' "\${MOCK_METRO_FINGERPRINT:-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}"`,
    python3: `exit 0`,
    xcrun: `if [ "$2" = list ]; then echo '{"devices":{"iOS":[{"name":"iPhone 18 Pro Max","state":"Booted","udid":"device"}]}}'; else echo dark; fi`,
    docker: `if [ "$1" = ps ]; then echo container; else echo '1|Local Demo Category'; fi`,
    git: `if [ "$1" = rev-parse ]; then echo abc; else printf '.expo/verify-test-input\\0'; fi`,
    maestro: `echo "$*" >> "$MOCK_LOG"; case "$*" in *catalog*) [ "\${FAIL_CATALOG:-0}" != 1 ] ;; esac`,
  };
  for (const [name, body] of Object.entries(mocks))
    writeFileSync(path.join(tmp, "bin", name), `#!/bin/sh\n${body}\n`, {
      mode: 0o755,
    });
  const env = {
    ...process.env,
    PATH: `${path.join(tmp, "bin")}:${process.env.PATH}`,
    IOS_VERIFY_RESULT_DIR: path.join(tmp, "results"),
    MOCK_LOG: path.join(tmp, "calls"),
  };
  const run = (args = [], extra = {}) =>
    spawnSync(process.execPath, ["scripts/verify-ios.mjs", ...args], {
      cwd: root,
      env: { ...env, ...extra },
      encoding: "utf8",
    });
  assert.equal(run([], { FAIL_CATALOG: "1" }).status, 1);
  assert.equal(run([], { IOS_SIMULATOR_TEST_ACCOUNT: "jamie" }).status, 1);
  assert.equal(run([], { IOS_SIMULATOR_OWNER: "frank" }).status, 1);
  assert.equal(run(["--resume"]).status, 0);
  let calls = readFileSync(env.MOCK_LOG, "utf8").trim().split("\n");
  assert.equal(calls.length, 3, "resume should rerun only failed category");
  assert.equal(run(["--resume"]).status, 0);
  assert.equal(readFileSync(env.MOCK_LOG, "utf8").trim().split("\n").length, 3);
  writeFileSync(fixture, "second");
  assert.equal(run(["--resume"]).status, 0);
  calls = readFileSync(env.MOCK_LOG, "utf8").trim().split("\n");
  assert.equal(calls.length, 5, "content change must invalidate both rows");
  assert.equal(
    run(["--resume"], { MOCK_METRO_FINGERPRINT: "b".repeat(64) }).status,
    0,
  );
  calls = readFileSync(env.MOCK_LOG, "utf8").trim().split("\n");
  assert.equal(
    calls.length,
    7,
    "Metro configuration change must invalidate both rows",
  );
  assert.equal(
    run(["--resume"], { MOCK_METRO_FINGERPRINT: "invalid" }).status,
    1,
  );
  assert.equal(readFileSync(env.MOCK_LOG, "utf8").trim().split("\n").length, 7);
  console.log("iOS verification checkpoint scenarios passed.");
} finally {
  rmSync(tmp, { recursive: true, force: true });
  rmSync(fixture, { force: true });
}
