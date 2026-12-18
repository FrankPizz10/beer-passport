#!/usr/bin/env node
/**
 * Configuration validation tests for Constants/env.ts.
 *
 * The config module parses and validates at import time and throws on bad
 * input, so each scenario runs in a fresh Node process with a controlled
 * environment. The module is first compiled standalone with the project's
 * TypeScript compiler (it depends only on zod).
 *
 * Run: npm run test:config
 */
import { execFileSync, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-config-test");
const compiledModule = join(outDir, "env.js");

const baseEnv = {
  EXPO_PUBLIC_APP_ENV: "development",
  EXPO_PUBLIC_API_URL: "https://dev-api.beerpassport.example",
  EXPO_PUBLIC_PRODUCTION_API_URL: "https://api.beerpassport.example",
  EXPO_PUBLIC_API_KEY: "example-api-key",
  EXPO_PUBLIC_AUTH_DOMAIN: "example.firebaseapp.com",
  EXPO_PUBLIC_PROJECT_ID: "example-project",
  EXPO_PUBLIC_STORAGE_BUCKET: "example-project.appspot.com",
  EXPO_PUBLIC_MESSAGE_SENDER_ID: "1234567890",
  EXPO_PUBLIC_APP_ID: "1:1234567890:web:abcdef",
  EXPO_PUBLIC_EXPO_PROJECT_ID: "example-expo-project",
};

function runScenario(overrides) {
  const env = { ...baseEnv, ...overrides };
  for (const key of Object.keys(env)) {
    if (env[key] === undefined) delete env[key];
  }
  const child = spawnSync(
    process.execPath,
    [
      "-e",
      `const m = require(${JSON.stringify(compiledModule)});` +
        `console.log(JSON.stringify({ appEnv: m.config.appEnv, apiUrl: m.config.apiUrl, googleWebClientId: m.config.googleWebClientId ?? null }));`,
    ],
    { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" },
  );
  return {
    ok: child.status === 0,
    stdout: child.stdout ?? "",
    stderr: child.stderr ?? "",
  };
}

const scenarios = [
  {
    name: "valid development configuration passes",
    overrides: {
      EXPO_PUBLIC_FIREBASE_EMULATOR: "http://localhost:9099",
    },
    expectOk: true,
    expectOutput: '"appEnv":"development"',
  },
  {
    name: "valid production configuration passes",
    overrides: {
      EXPO_PUBLIC_APP_ENV: "production",
      EXPO_PUBLIC_API_URL: "https://api.beerpassport.example",
      EXPO_PUBLIC_PRODUCTION_API_URL: undefined,
    },
    expectOk: true,
    expectOutput: '"appEnv":"production"',
  },
  {
    name: "missing required EXPO_PUBLIC_API_URL fails with an actionable message",
    overrides: { EXPO_PUBLIC_API_URL: undefined },
    expectOk: false,
    expectOutput: "EXPO_PUBLIC_API_URL",
  },
  {
    name: "invalid API URL fails",
    overrides: { EXPO_PUBLIC_API_URL: "not-a-url" },
    expectOk: false,
    expectOutput: "EXPO_PUBLIC_API_URL",
  },
  {
    name: "invalid environment name fails",
    overrides: { EXPO_PUBLIC_APP_ENV: "staging" },
    expectOk: false,
    expectOutput: "EXPO_PUBLIC_APP_ENV",
  },
  {
    name: "development build pointing at the production API is refused",
    overrides: {
      EXPO_PUBLIC_API_URL: "https://api.beerpassport.example",
    },
    expectOk: false,
    expectOutput: "must never",
  },
  {
    name: "production build pointing at a local API is refused",
    overrides: {
      EXPO_PUBLIC_APP_ENV: "production",
      EXPO_PUBLIC_API_URL: "http://localhost:3000",
      EXPO_PUBLIC_PRODUCTION_API_URL: undefined,
    },
    expectOk: false,
    expectOutput: "local address",
  },
  {
    name: "Firebase emulator outside development is refused",
    overrides: {
      EXPO_PUBLIC_APP_ENV: "preview",
      EXPO_PUBLIC_FIREBASE_EMULATOR: "http://localhost:9099",
    },
    expectOk: false,
    expectOutput: "EXPO_PUBLIC_FIREBASE_EMULATOR",
  },
  {
    name: "production build cannot activate simulator test mode",
    overrides: {
      EXPO_PUBLIC_APP_ENV: "production",
      EXPO_PUBLIC_API_URL: "https://api.beerpassport.example",
      EXPO_PUBLIC_PRODUCTION_API_URL: undefined,
      EXPO_PUBLIC_SIMULATOR_TEST_MODE: "true",
      EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT: "alex",
    },
    expectOk: false,
    expectOutput: "may only be enabled in development builds",
  },
  {
    name: "simulator test mode refuses remote API or Auth",
    overrides: {
      EXPO_PUBLIC_SIMULATOR_TEST_MODE: "true",
      EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT: "alex",
      EXPO_PUBLIC_FIREBASE_EMULATOR: "http://localhost:9099",
    },
    expectOk: false,
    expectOutput: "requires a local API",
  },
  {
    name: "Google web client ID is optional and exposed when set (P0.9)",
    overrides: {
      EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID:
        "1234567890-example.apps.googleusercontent.com",
    },
    expectOk: true,
    expectOutput:
      '"googleWebClientId":"1234567890-example.apps.googleusercontent.com"',
  },
  {
    name: "configuration is valid with Google sign-in unconfigured (P0.9)",
    overrides: {},
    expectOk: true,
    expectOutput: '"googleWebClientId":null',
  },
];

let failures = 0;
try {
  execFileSync(
    join(repoRoot, "node_modules", ".bin", "tsc"),
    [
      "Constants/env.ts",
      "--outDir",
      outDir,
      "--module",
      "commonjs",
      "--target",
      "es2022",
      "--moduleResolution",
      "node",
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

  for (const scenario of scenarios) {
    const result = runScenario(scenario.overrides);
    const combined = result.stdout + result.stderr;
    const passed =
      result.ok === scenario.expectOk &&
      combined.includes(scenario.expectOutput);
    if (passed) {
      console.log(`PASS  ${scenario.name}`);
    } else {
      failures += 1;
      console.log(`FAIL  ${scenario.name}`);
      console.log(
        `      expected ok=${scenario.expectOk} and output containing ${JSON.stringify(scenario.expectOutput)}`,
      );
      console.log(`      got ok=${result.ok}`);
      console.log(
        `      output: ${combined.split("\n").slice(0, 6).join("\n      ")}`,
      );
    }
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`\n${failures} config scenario(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${scenarios.length} config scenarios passed.`);
