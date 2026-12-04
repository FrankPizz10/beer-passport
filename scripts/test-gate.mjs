#!/usr/bin/env node
/**
 * Version-gate scenario tests (P0.3a).
 *
 * The gate's decision logic (versionGate/policy.ts,
 * versionGate/fetchPolicy.ts) is dependency-injected and free of
 * React Native / Firebase imports by design, so it compiles standalone
 * with the project's TypeScript compiler and runs headlessly against
 * fake Remote Config sources. No network, no Firebase, no device.
 * The API-client scenarios reuse api/client.ts to pin the P0.3a
 * metadata/incompatibility status: metadata injection is disabled
 * (no agreed backend contract) and no incompatibility signal is
 * mapped yet.
 *
 * Run: npm run test:gate
 */
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-gate-test");

let failures = 0;
let passes = 0;
function check(name, condition, detail = "") {
  if (condition) {
    passes += 1;
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}${detail ? `\n      ${detail}` : ""}`);
  }
}

function compileModules() {
  execFileSync(
    join(repoRoot, "node_modules", ".bin", "tsc"),
    [
      "versionGate/policy.ts",
      "versionGate/fetchPolicy.ts",
      "api/client.ts",
      "--outDir",
      outDir,
      "--rootDir",
      ".",
      "--module",
      "node16",
      "--moduleResolution",
      "node16",
      "--target",
      "es2022",
      "--ignoreConfig",
      "--ignoreDeprecations",
      "6.0",
      "--esModuleInterop",
      "--skipLibCheck",
      "--strict",
      "--types",
      "node",
    ],
    { cwd: repoRoot, stdio: "pipe" },
  );
}

// ---------- fixtures ----------

const STORE_VALUES = {
  minimum_version_ios: "2.0.0",
  latest_version_ios: "2.1.0",
  update_url_ios: "https://apps.apple.com/app/beer-passport/id123456789",
  minimum_version_android: "1.5.0",
  latest_version_android: "1.6.0",
  update_url_android:
    "https://play.google.com/store/apps/details?id=com.frank_pizz10.beerpassport",
};

function makeSource(values, fetchImpl) {
  return {
    fetchAndActivate: fetchImpl ?? (async () => true),
    getString: (key) => values[key] ?? "",
  };
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// ---------- scenarios ----------

async function main() {
  compileModules();
  const {
    compareVersions,
    parseVersion,
    evaluateGate,
    shouldShowOptionalPrompt,
    resolveGateRender,
    validatePolicy,
    DEFAULT_POLICY,
  } = await import(join(outDir, "versionGate/policy.js"));
  const { loadVersionPolicy } = await import(
    join(outDir, "versionGate/fetchPolicy.js")
  );
  const { ApiClient } = await import(join(outDir, "api/client.js"));
  const { isRetryableApiError } = await import(join(outDir, "api/errors.js"));

  // 1. Semantic version comparison: numeric segments, never strings.
  {
    const cases = [
      ["2.10.0", "2.9.0", 1], // the §14.4 acceptance case
      ["2.9.0", "2.10.0", -1],
      ["1.0.12", "1.0.12", 0],
      ["2.1", "2.1.0", 0], // missing segments count as 0
      ["1.0.0", "2.0.0", -1],
      ["2.0.0", "1.9.9", 1],
      ["1.2.3", "1.2.4", -1],
      ["10.0.0", "9.9.9", 1],
      ["v1.2.3", "1.2.3", 0],
      ["1.2.3+45", "1.2.3", 0], // build metadata ignored
    ];
    const bad = cases.filter(
      ([a, b, expected]) =>
        Math.sign(compareVersions(a, b) ?? NaN) !== expected,
    );
    check(
      "semver comparison table (incl. 2.10.0 > 2.9.0)",
      bad.length === 0,
      JSON.stringify(bad),
    );
    check(
      "unparseable versions are rejected, comparison fails open as null",
      parseVersion("two.point.oh") === null &&
        parseVersion("1.2.x") === null &&
        parseVersion("1.2.3-beta") === null &&
        compareVersions("1.0.0", "garbage") === null,
    );
  }

  // 2. Per-platform policy selection: iOS and Android are independent.
  {
    const ios = await loadVersionPolicy({
      source: makeSource(STORE_VALUES),
      platform: "ios",
    });
    const android = await loadVersionPolicy({
      source: makeSource(STORE_VALUES),
      platform: "android",
    });
    check(
      "iOS policy selection reads the iOS parameters",
      ios.origin === "remote" &&
        ios.policy.minimumVersion === "2.0.0" &&
        ios.policy.latestVersion === "2.1.0" &&
        ios.policy.updateUrl.includes("apps.apple.com"),
      JSON.stringify(ios),
    );
    check(
      "Android policy selection reads the Android parameters",
      android.origin === "remote" &&
        android.policy.minimumVersion === "1.5.0" &&
        android.policy.latestVersion === "1.6.0" &&
        android.policy.updateUrl.includes("play.google.com"),
      JSON.stringify(android),
    );
  }

  // 3. Evaluation paths against the iOS policy (min 2.0.0, latest 2.1.0).
  {
    const policy = {
      minimumVersion: "2.0.0",
      latestVersion: "2.1.0",
      updateUrl: STORE_VALUES.update_url_ios,
    };
    check(
      "at latest: current",
      evaluateGate("2.1.0", policy).state === "current",
    );
    check(
      "newer than latest: current",
      evaluateGate("2.2.0", policy).state === "current",
    );
    check(
      "between minimum and latest: optional update",
      evaluateGate("2.0.5", policy).state === "optional" &&
        evaluateGate("2.0.0", policy).state === "optional",
    );
    check(
      "below minimum: required update",
      evaluateGate("1.0.12", policy).state === "required",
    );
    check(
      "unparseable installed version fails open as current",
      evaluateGate("not-a-version", policy).state === "current",
    );
    check(
      "bundled defaults never block or nudge any install",
      ["0.0.1", "1.0.12", "2.0.0", "99.0.0"].every(
        (v) => evaluateGate(v, DEFAULT_POLICY).state === "current",
      ),
    );
  }

  // 4. Malformed remote policies fall back to the bundled defaults.
  {
    const malformed = [
      [
        "bad semver",
        {
          minimumVersion: "two.point.oh",
          latestVersion: "2.1.0",
          updateUrl: STORE_VALUES.update_url_ios,
        },
      ],
      [
        "minimum greater than latest",
        {
          minimumVersion: "2.2.0",
          latestVersion: "2.1.0",
          updateUrl: STORE_VALUES.update_url_ios,
        },
      ],
      [
        "non-store update URL",
        {
          minimumVersion: "2.0.0",
          latestVersion: "2.1.0",
          updateUrl: "https://evil.example.com/update",
        },
      ],
      [
        "non-https store URL",
        {
          minimumVersion: "2.0.0",
          latestVersion: "2.1.0",
          updateUrl: "http://apps.apple.com/app/beer-passport/id123456789",
        },
      ],
      [
        "update URL that is not a URL",
        {
          minimumVersion: "2.0.0",
          latestVersion: "2.1.0",
          updateUrl: "update now please",
        },
      ],
      [
        "missing update URL for an active policy",
        { minimumVersion: "2.0.0", latestVersion: "2.1.0", updateUrl: "" },
      ],
      [
        "wrong platform's store URL",
        {
          minimumVersion: "2.0.0",
          latestVersion: "2.1.0",
          updateUrl: STORE_VALUES.update_url_android,
        },
      ],
    ];
    for (const [name, raw] of malformed) {
      const result = validatePolicy("ios", raw);
      check(
        `malformed policy discarded: ${name}`,
        result.ok === false,
        JSON.stringify(result),
      );
    }
    const loaded = await loadVersionPolicy({
      source: makeSource({
        ...STORE_VALUES,
        minimum_version_ios: "9.9.9",
        latest_version_ios: "1.0.0",
      }),
      platform: "ios",
    });
    check(
      "invalid remote policy loads as bundled defaults (fail open)",
      loaded.origin === "defaults" &&
        loaded.policy.minimumVersion === DEFAULT_POLICY.minimumVersion,
      JSON.stringify(loaded),
    );
    const empty = await loadVersionPolicy({
      source: makeSource({}),
      platform: "android",
    });
    check(
      "empty remote values load as bundled defaults (fail open)",
      empty.origin === "defaults",
      JSON.stringify(empty),
    );
  }

  // 5. Timeout and offline fail open.
  {
    const hanging = await loadVersionPolicy({
      source: makeSource(STORE_VALUES, () => new Promise(() => {})),
      platform: "ios",
      timeoutMs: 30,
    });
    check(
      "fetch timeout falls back to defaults (fail open)",
      hanging.origin === "defaults" && /timed out/.test(hanging.reason ?? ""),
      JSON.stringify(hanging),
    );
    const offline = await loadVersionPolicy({
      source: makeSource(STORE_VALUES, async () => {
        throw new Error("network unavailable");
      }),
      platform: "android",
    });
    check(
      "fetch failure (offline) falls back to defaults (fail open)",
      offline.origin === "defaults" &&
        offline.policy.minimumVersion === DEFAULT_POLICY.minimumVersion,
      JSON.stringify(offline),
    );
  }

  // 6. Deep-link entry cannot bypass a required update.
  {
    const policy = {
      minimumVersion: "2.0.0",
      latestVersion: "2.1.0",
      updateUrl: STORE_VALUES.update_url_ios,
    };
    const blockedEval = evaluateGate("1.0.12", policy);
    check(
      "pending deep link does not change a below-minimum outcome",
      resolveGateRender({
        evaluation: blockedEval,
        dismissedForLatestVersion: null,
        hasPendingDeepLink: true,
      }) === "blocked",
    );
    check(
      "pending deep link enters normally when the gate is open",
      resolveGateRender({
        evaluation: evaluateGate("2.1.0", policy),
        dismissedForLatestVersion: null,
        hasPendingDeepLink: true,
      }) === "app",
    );
    check(
      "no evaluation yet renders the loading view, not app content",
      resolveGateRender({
        evaluation: null,
        dismissedForLatestVersion: null,
      }) === "loading",
    );
  }

  // 7. Optional-prompt dismissal and re-prompt on a newer latest.
  {
    const policy = {
      minimumVersion: "2.0.0",
      latestVersion: "2.1.0",
      updateUrl: STORE_VALUES.update_url_ios,
    };
    const evaluation = evaluateGate("2.0.5", policy);
    check(
      "optional prompt shows until dismissed for that latest version",
      shouldShowOptionalPrompt(evaluation, null) === true &&
        resolveGateRender({ evaluation, dismissedForLatestVersion: null }) ===
          "app-with-prompt" &&
        shouldShowOptionalPrompt(evaluation, "2.1.0") === false &&
        resolveGateRender({
          evaluation,
          dismissedForLatestVersion: "2.1.0",
        }) === "app",
    );
    const bumped = evaluateGate("2.0.5", { ...policy, latestVersion: "2.2.0" });
    check(
      "a newer latest_version re-prompts after dismissal",
      shouldShowOptionalPrompt(bumped, "2.1.0") === true,
    );
    const required = evaluateGate("1.0.12", policy);
    check(
      "dismissal never applies to the required state",
      resolveGateRender({
        evaluation: required,
        dismissedForLatestVersion: "2.1.0",
      }) === "blocked",
    );
  }

  // 8. Recovery and policy rollback.
  {
    const policy = {
      minimumVersion: "2.0.0",
      latestVersion: "2.1.0",
      updateUrl: STORE_VALUES.update_url_ios,
    };
    check(
      "recovery: re-reading the installed version after updating clears the block",
      evaluateGate("1.0.12", policy).state === "required" &&
        evaluateGate("2.1.0", policy).state === "current",
    );
    const rolledBack = { ...policy, minimumVersion: "1.0.0" };
    check(
      "policy rollback: lowering minimum unblocks without an app change",
      evaluateGate("1.0.12", rolledBack).state === "optional",
    );
  }

  // 9. API metadata stays disabled: no agreed backend contract exists.
  {
    const metadataSource = readFileSync(
      join(repoRoot, "api", "metadata.ts"),
      "utf8",
    );
    check(
      "metadataHeaders() sends nothing (no agreed backend header contract)",
      /export function metadataHeaders\(\)[^{]*\{\s*return \{\};?\s*\}/.test(
        metadataSource,
      ),
      "metadataHeaders() no longer returns an empty header set",
    );
    const calls = [];
    const client = new ApiClient({
      baseUrl: "https://dev-api.beerpassport.example",
      fetchFn: async (url, init) => {
        calls.push({ url: String(url), init });
        return jsonResponse(200, { ok: true });
      },
      metadataHeaders: () => ({}),
    });
    await client.request({ path: "/beers/42", auth: false });
    check(
      "requests carry no invented version header",
      calls.length === 1 &&
        !("X-App-Version" in (calls[0].init.headers ?? {})) &&
        calls[0].init.headers["X-App-Version"] === undefined,
      JSON.stringify(calls[0]?.init.headers),
    );
  }

  // 10. Incompatibility handling is inert until the backend agrees a
  // signal: an HTTP 426 today is an ordinary non-retryable error, not
  // a fabricated gate trigger.
  {
    const client = new ApiClient({
      baseUrl: "https://dev-api.beerpassport.example",
      fetchFn: async () => jsonResponse(426, { Error: "Upgrade required" }),
    });
    let caught = null;
    try {
      await client.request({ path: "/beers/42", auth: false });
    } catch (error) {
      caught = error;
    }
    check(
      "undocumented incompatibility response maps to a plain non-retryable error",
      caught !== null &&
        caught.name === "ApiError" &&
        caught.kind === "unexpected" &&
        isRetryableApiError(caught) === false,
      caught ? `${caught.name}/${caught.kind}` : "no error thrown",
    );
  }
}

try {
  await main();
} catch (error) {
  failures += 1;
  console.error("FAIL  test run aborted:", error);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`\n${failures} gate scenario(s) failed (${passes} passed).`);
  process.exit(1);
}
console.log(`\nAll ${passes} gate scenarios passed.`);
