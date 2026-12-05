#!/usr/bin/env node
/**
 * Firebase Analytics scenario tests (P0.11).
 *
 * The analytics core (analytics/events.ts, analytics/client.ts,
 * analytics/transports.ts, analytics/navigation.ts,
 * analytics/policy.ts) is dependency-injected and free of React
 * Native / Firebase imports by design, so it compiles standalone
 * and runs headlessly: the closed event taxonomy is verified against
 * unknown events and unknown parameters, scrubbing is verified
 * against planted PII (email, Firebase UID, Bearer token, JWT,
 * password, query text, beer names) that must never survive into a
 * transport call, disabled/no-op behavior is verified with the
 * transport absent or throwing, screen dedupe is verified against
 * repeated and alternating routes, and the enabled policy is
 * verified for dev / preview / production / kill-switch inputs.
 *
 * The native transport's degradation path IS covered: in plain Node
 * the `@react-native-firebase/analytics` native module cannot load,
 * and createAnalyticsTransport must resolve to null rather than
 * throw (mirroring the monitoring suite's Sentry check).
 *
 * What is NOT covered here (needs a renderer or a device, recorded
 * in docs/analytics.md): the app wiring (`analytics/index.ts`,
 * including the lazy config read and the `__DEV__` flag), the
 * React Navigation listener in `app/AppProviders.tsx`, event
 * delivery to Firebase DebugView / production Analytics, and the
 * native config plugin's effect on a built binary. The Jest render
 * tests pin the screen call sites that do log (login success logs
 * the method only); the node suite pins that nothing sensitive can
 * be emitted through the client at all.
 *
 * Run: npm run test:analytics
 */
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-analytics-test");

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
      "analytics/events.ts",
      "analytics/client.ts",
      "analytics/transports.ts",
      "analytics/navigation.ts",
      "analytics/policy.ts",
      "analytics/analyticsTransport.ts",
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

function encodeFixtureSegment(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

const PLANTED = {
  email: "frank.test@example.com",
  bearer: "SECRET_BEARER_TOKEN_123",
  // Build a JWT-shaped fake at runtime so secret scanners do not mistake
  // this scrubber test fixture for a credential committed to source.
  jwt: [
    encodeFixtureSegment({ alg: "HS256", typ: "JWT" }),
    encodeFixtureSegment({ sub: "test-fixture", scope: "fixture" }),
    "fixture-signature",
  ].join("."),
  uid: "firebase-uid-9f8e7d6c5b",
  password: "hunter2-secret-password",
  queryText: "secret ipa query text",
  beerName: "Secret Stout Name",
  // Synthetic generic-key-shaped test value; assembled at runtime.
  token: ["test", "fixture", "opaque", "credential"].join("_"),
};

function containsSecrets(serialized) {
  return Object.values(PLANTED).filter((secret) => serialized.includes(secret));
}

function makeRecordingTransport() {
  const events = [];
  const screens = [];
  const collectionFlags = [];
  return {
    events,
    screens,
    collectionFlags,
    logEvent(name, params) {
      events.push({ name, params });
    },
    logScreenView(screenName) {
      screens.push(screenName);
    },
    setCollectionEnabled(enabled) {
      collectionFlags.push(enabled);
    },
  };
}

function makeThrowingTransport() {
  return {
    logEvent() {
      throw new Error("transport boom");
    },
    logScreenView() {
      throw new Error("transport boom");
    },
    setCollectionEnabled() {
      throw new Error("transport boom");
    },
  };
}

async function main() {
  compileModules();

  const events = await import(join(outDir, "analytics/events.js"));
  const { AnalyticsClient } = await import(join(outDir, "analytics/client.js"));
  const transports = await import(join(outDir, "analytics/transports.js"));
  const navigation = await import(join(outDir, "analytics/navigation.js"));
  const policy = await import(join(outDir, "analytics/policy.js"));
  const nativeTransport = await import(
    join(outDir, "analytics/analyticsTransport.js")
  );

  // ===== 1. Closed event allowlist =====

  {
    const valid = {
      screen_view: { screen_name: "Beer" },
      login: { method: "password" },
      sign_up: { method: "google" },
      profile_completed: {},
      beer_logged: { source: "beer_screen" },
      beer_unlogged: { source: "search" },
      collection_created: {},
      friend_request_sent: {},
      search_performed: {},
      share_opened: { target: "beer" },
      version_gate_blocked: {},
      version_gate_dismissed: {},
    };
    let allOk = true;
    let detail = "";
    for (const [name, params] of Object.entries(valid)) {
      const scrubbed = events.scrubEvent(name, params);
      if (
        scrubbed === null ||
        scrubbed.name !== name ||
        JSON.stringify(scrubbed.params) !== JSON.stringify(params)
      ) {
        allOk = false;
        detail = `${name} -> ${JSON.stringify(scrubbed)}`;
        break;
      }
    }
    check("allowlist: every taxonomy event scrubs to itself", allOk, detail);
    check(
      "allowlist: all three auth methods are accepted",
      ["password", "google", "apple"].every(
        (method) =>
          events.scrubEvent("login", { method })?.params.method === method,
      ),
    );
    check(
      "allowlist: all beer-log sources are accepted",
      ["beer_screen", "search", "collection"].every(
        (source) =>
          events.scrubEvent("beer_logged", { source })?.params.source ===
          source,
      ),
    );
  }

  {
    check(
      "allowlist: unknown event name logs nothing",
      events.scrubEvent("user_signed_in", { method: "password" }) === null &&
        events.scrubEvent("login_success", {}) === null &&
        events.scrubEvent("", {}) === null,
    );
    check(
      "allowlist: firebase_/google_ prefixed names log nothing",
      events.scrubEvent("firebase_login", {}) === null &&
        events.scrubEvent("google_sign_in", {}) === null,
    );
    check(
      "allowlist: unknown parameter is dropped, known one kept",
      JSON.stringify(
        events.scrubEvent("login", {
          method: "password",
          email: PLANTED.email,
          uid: PLANTED.uid,
        })?.params,
      ) === JSON.stringify({ method: "password" }),
    );
    check(
      "allowlist: wrong enum value drops the whole event",
      events.scrubEvent("login", { method: "oauth" }) === null &&
        events.scrubEvent("beer_logged", { source: "brewery_screen" }) ===
          null &&
        events.scrubEvent("share_opened", { target: "brewery" }) === null,
    );
    check(
      "allowlist: missing required parameter drops the event",
      events.scrubEvent("login", {}) === null &&
        events.scrubEvent("login") === null &&
        events.scrubEvent("beer_logged", {}) === null,
    );
    check(
      "allowlist: non-object params drop the event",
      events.scrubEvent("login", "password") === null &&
        events.scrubEvent("login", ["password"]) === null &&
        events.scrubEvent("login", 42) === null,
    );
    check(
      "allowlist: no-parameter events accept an absent params object",
      events.scrubEvent("profile_completed")?.name === "profile_completed" &&
        events.scrubEvent("search_performed", {})?.name === "search_performed",
    );
  }

  // ===== 2. Parameter scrubbing: sensitive data cannot be emitted =====

  {
    // Fuzz-style: a params object full of PII, passed to every event
    // that takes parameters. Nothing planted may survive, and the
    // only values that may reach a transport are the allowlisted
    // enum words.
    const piiParams = {
      method: "password",
      source: "beer_screen",
      target: "beer",
      screen_name: "Beer",
      email: PLANTED.email,
      uid: PLANTED.uid,
      user_id: PLANTED.uid,
      token: PLANTED.token,
      authorization: `Bearer ${PLANTED.bearer}`,
      password: PLANTED.password,
      search_term: PLANTED.queryText,
      beer_name: PLANTED.beerName,
      query: PLANTED.queryText,
    };
    let leaked = [];
    let allOk = true;
    for (const name of events.ANALYTICS_EVENT_NAMES) {
      const scrubbed = events.scrubEvent(name, piiParams);
      if (scrubbed === null) continue;
      const serialized = JSON.stringify(scrubbed);
      const found = containsSecrets(serialized);
      if (found.length > 0) {
        allOk = false;
        leaked = found;
        break;
      }
      // And the surviving params must be exactly the allowlisted ones.
      const allowedKeys = Object.keys(events.ANALYTICS_EVENT_SCHEMAS[name]);
      if (Object.keys(scrubbed.params).some((k) => !allowedKeys.includes(k))) {
        allOk = false;
        leaked = [`extra key in ${name}`];
        break;
      }
    }
    check(
      "scrubbing: PII-stuffed params never leak into any event",
      allOk,
      leaked.join(", "),
    );
  }

  {
    check(
      "scrubbing: email as a method value drops the event",
      events.scrubEvent("login", { method: PLANTED.email }) === null,
    );
    check(
      "scrubbing: JWT as a method value drops the event",
      events.scrubEvent("login", { method: PLANTED.jwt }) === null,
    );
    check(
      "scrubbing: Bearer token as a method value drops the event",
      events.scrubEvent("login", { method: `Bearer ${PLANTED.bearer}` }) ===
        null,
    );
    check(
      "scrubbing: Firebase UID as a method value drops the event",
      events.scrubEvent("login", { method: PLANTED.uid }) === null,
    );
    check(
      "scrubbing: nested object as a parameter value drops the event",
      events.scrubEvent("beer_logged", {
        source: { value: "beer_screen" },
      }) === null,
    );
    check(
      "scrubbing: wrong-typed parameter values drop the event",
      events.scrubEvent("login", { method: 42 }) === null &&
        events.scrubEvent("login", { method: true }) === null &&
        events.scrubEvent("login", { method: null }) === null,
    );
    check(
      "scrubbing: over-long free text as a screen name drops the event",
      events.scrubEvent("screen_view", {
        screen_name: "x".repeat(101),
      }) === null,
    );
    check(
      "scrubbing: unknown route name drops the screen event",
      events.scrubEvent("screen_view", { screen_name: "AdminPanel" }) ===
        null &&
        events.scrubEvent("screen_view", {
          screen_name: "BottomTabNavigator",
        }) === null,
    );
    check(
      "scrubbing: scrubEvent never throws on hostile input",
      (() => {
        try {
          events.scrubEvent(null);
          events.scrubEvent(undefined);
          events.scrubEvent("login", Object.create(null));
          events.scrubEvent("login", {
            method: {
              toString: () => {
                throw new Error("boom");
              },
            },
          });
          return true;
        } catch {
          return false;
        }
      })(),
    );
  }

  // ===== 3. Client: disabled / no-op behavior =====

  {
    const client = new AnalyticsClient();
    check(
      "client: starts disabled — log and logScreen are no-ops",
      client.isEnabled === false &&
        client.log("login", { method: "password" }) === false &&
        client.logScreen("Beer") === false,
    );
    const recording = makeRecordingTransport();
    const enabled = new AnalyticsClient({
      transport: recording,
      enabled: true,
    });
    enabled.setEnabled(false);
    check(
      "client: setEnabled(false) stops all delivery",
      enabled.log("login", { method: "password" }) === false &&
        enabled.logScreen("Beer") === false &&
        recording.events.length === 0 &&
        recording.screens.length === 0,
    );
    const noTransport = new AnalyticsClient({ enabled: true });
    check(
      "client: enabled with no transport attached logs nothing",
      noTransport.log("login", { method: "password" }) === false &&
        noTransport.logScreen("Beer") === false,
    );
    const throwing = new AnalyticsClient({
      transport: makeThrowingTransport(),
      enabled: true,
    });
    let threw = false;
    try {
      throwing.log("login", { method: "password" });
      throwing.logScreen("Beer");
      throwing.setEnabled(false);
      throwing.setEnabled(true);
    } catch {
      threw = true;
    }
    check("client: a throwing transport never throws to the caller", !threw);
    check(
      "client: a throwing transport reports no deliveries",
      throwing.log("login", { method: "password" }) === false &&
        throwing.logScreen("Beer") === false,
    );
  }

  // ===== 4. Client: representative flows deliver scrubbed events =====

  {
    const recording = makeRecordingTransport();
    const client = new AnalyticsClient({
      transport: recording,
      enabled: true,
    });
    check(
      "flow: login success logs the method only",
      client.log("login", { method: "google" }) === true &&
        recording.events.length === 1 &&
        recording.events[0].name === "login" &&
        JSON.stringify(recording.events[0].params) ===
          JSON.stringify({ method: "google" }),
    );
    check(
      "flow: sign-up success logs the method only",
      client.log("sign_up", { method: "apple" }) === true &&
        recording.events[1].name === "sign_up",
    );
    check(
      "flow: beer log logs the source enum only",
      client.log("beer_logged", { source: "beer_screen" }) === true &&
        JSON.stringify(recording.events[2].params) ===
          JSON.stringify({ source: "beer_screen" }),
    );
    check(
      "flow: unknown event / PII params never reach the transport",
      client.log("user_signed_in", { method: "password" }) === false &&
        client.log("login", {
          method: "password",
          email: PLANTED.email,
          uid: PLANTED.uid,
          token: PLANTED.token,
        }) === true &&
        JSON.stringify(recording.events[3].params) ===
          JSON.stringify({ method: "password" }) &&
        containsSecrets(JSON.stringify(recording.events)).length === 0,
    );
    check(
      "flow: no-parameter events log with empty params",
      client.log("search_performed") === true &&
        client.log("profile_completed") === true &&
        JSON.stringify(recording.events[4].params) === "{}" &&
        JSON.stringify(recording.events[5].params) === "{}",
    );
  }

  // ===== 5. Client: screen dedupe =====

  {
    const recording = makeRecordingTransport();
    const client = new AnalyticsClient({
      transport: recording,
      enabled: true,
    });
    check(
      "screens: same screen twice in a row logs once",
      client.logScreen("Beer") === true &&
        client.logScreen("Beer") === false &&
        recording.screens.length === 1 &&
        recording.screens[0] === "Beer",
    );
    check(
      "screens: a different screen logs again",
      client.logScreen("Brewery") === true && recording.screens.length === 2,
    );
    check(
      "screens: returning to the previous screen logs again",
      client.logScreen("Beer") === true && recording.screens.length === 3,
    );
    check(
      "screens: unknown route names log nothing",
      client.logScreen("AdminPanel") === false &&
        client.logScreen("BottomTabNavigator") === false &&
        client.logScreen("") === false &&
        recording.screens.length === 3,
    );
    check(
      "screens: re-enabling re-arms the current screen",
      (() => {
        client.setEnabled(false);
        client.setEnabled(true);
        return (
          client.logScreen("Beer") === true && recording.screens.length === 4
        );
      })(),
    );
  }

  // ===== 6. Transports =====

  {
    const noop = transports.createNoopAnalyticsTransport();
    let threw = false;
    try {
      noop.logEvent("login", { method: "password" });
      noop.logScreenView("Beer");
      noop.setCollectionEnabled(true);
    } catch {
      threw = true;
    }
    check("transports: no-op accepts everything and throws nothing", !threw);
    const lines = [];
    const consoleTransport = transports.createConsoleAnalyticsTransport(
      (message) => lines.push(message),
    );
    consoleTransport.logEvent("login", { method: "password" });
    consoleTransport.logScreenView("Beer");
    check(
      "transports: console transport logs the scrubbed event only",
      lines.length === 2 &&
        lines[0].includes("login") &&
        lines[0].includes("password") &&
        lines[1].includes("Beer"),
    );
  }

  // ===== 7. Enabled policy =====

  {
    const resolve = policy.resolveAnalyticsEnabled;
    check(
      "policy: kill-switch false disables collection everywhere",
      resolve({ isDev: false, isDevelopmentEnv: false, envFlag: false }) ===
        false &&
        resolve({ isDev: true, isDevelopmentEnv: true, envFlag: false }) ===
          false,
    );
    check(
      "policy: explicit true enables collection even in development",
      resolve({ isDev: true, isDevelopmentEnv: true, envFlag: true }) === true,
    );
    check(
      "policy: unset flag follows the build (on outside dev)",
      resolve({ isDev: false, isDevelopmentEnv: false }) === true,
    );
    check(
      "policy: unset flag is off for a dev bundle",
      resolve({ isDev: true, isDevelopmentEnv: false }) === false,
    );
    check(
      "policy: unset flag is off for the development environment",
      resolve({ isDev: false, isDevelopmentEnv: true }) === false,
    );
  }

  // ===== 8. Navigation state resolution =====

  {
    const getName = navigation.getActiveRouteName;
    check(
      "navigation: flat state resolves the focused route",
      getName({ index: 0, routes: [{ name: "Login" }] }) === "Login" &&
        getName({
          index: 1,
          routes: [{ name: "Login" }, { name: "Beer" }],
        }) === "Beer",
    );
    check(
      "navigation: nested tab state resolves the deepest route",
      getName({
        index: 0,
        routes: [
          {
            name: "BottomTabNavigator",
            state: {
              index: 1,
              routes: [{ name: "Home" }, { name: "SearchBeers" }],
            },
          },
        ],
      }) === "SearchBeers",
    );
    check(
      "navigation: malformed state resolves to nothing, never throws",
      getName(undefined) === undefined &&
        getName(null) === undefined &&
        getName({}) === undefined &&
        getName({ index: 0, routes: [] }) === undefined &&
        getName({ index: 5, routes: [{ name: "Beer" }] }) === undefined &&
        getName({ index: 0, routes: [{}] }) === undefined &&
        getName({ index: 0, routes: [{ name: "" }] }) === undefined,
    );
  }

  // ===== 9. Native transport degradation =====

  {
    let result = "not-run";
    let threw = false;
    try {
      result = await nativeTransport.createAnalyticsTransport();
    } catch {
      threw = true;
    }
    check(
      "transport: native module unavailable in Node resolves to null, never throws",
      threw === false && result === null,
    );
  }

  console.log(`\n${passes} passed, ${failures} failed`);
  if (failures > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("test-analytics crashed:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    rmSync(outDir, { recursive: true, force: true });
    process.exit(process.exitCode ?? 0);
  });
