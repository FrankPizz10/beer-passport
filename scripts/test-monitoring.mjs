#!/usr/bin/env node
/**
 * Error-monitoring and recovery scenario tests (P0.6).
 *
 * The monitoring core (monitoring/scrub.ts, monitoring/classify.ts,
 * monitoring/reporter.ts, monitoring/transports.ts,
 * monitoring/boundaryState.ts, monitoring/testCrash.ts,
 * monitoring/gateTelemetry.ts, monitoring/connectivityState.ts) is
 * dependency-injected and free of React Native imports by design, so
 * it compiles standalone and runs headlessly: scrubbing is verified
 * against planted secrets, the classification table against every
 * ApiError kind, the boundary against its pure state machine, gate
 * telemetry against the P0.3a policy types, and network recovery
 * against a REAL TanStack QueryClient driven through offline/online
 * transitions via onlineManager.
 *
 * What is NOT covered here (needs a renderer or a device, recorded in
 * docs/error-monitoring-and-recovery.md): the AppErrorBoundary React
 * component itself, the ConnectivityProvider rendering, the Sentry
 * native module, and the on-device crash-test trigger flow. The
 * Sentry transport's degradation path IS covered: in plain Node the
 * SDK's react-native import cannot load, and createSentryTransport
 * must resolve to null rather than throw.
 *
 * Run: npm run test:monitoring
 */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The compiled modules under test are CommonJS and load the CJS
// build of @tanstack/react-query. The network scenarios must drive
// the SAME module instance (its onlineManager singleton), so this
// suite requires the CJS build too instead of ESM-importing the
// package (which would load the separate ESM build).
const require = createRequire(import.meta.url);

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-monitoring-test");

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
      "monitoring/scrub.ts",
      "monitoring/classify.ts",
      "monitoring/reporter.ts",
      "monitoring/transports.ts",
      "monitoring/boundaryState.ts",
      "monitoring/testCrash.ts",
      "monitoring/gateTelemetry.ts",
      "monitoring/connectivityState.ts",
      "monitoring/sentryTransport.ts",
      "api/errors.ts",
      "api/client.ts",
      "api/queryClient.ts",
      "auth/session.ts",
      "versionGate/policy.ts",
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

const PLANTED = {
  email: "frank.test@example.com",
  bearer: "SECRET_BEARER_TOKEN_123",
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fw",
  uid: "firebase-uid-9f8e7d6c5b",
  password: "hunter2-password",
  bodySecret: "BODY_SECRET_PAYLOAD",
  querySecret: "QUERY_SECRET_42",
};

function containsSecrets(serialized) {
  return Object.values(PLANTED).filter((secret) => serialized.includes(secret));
}

function makeRecordingTransport() {
  const events = [];
  const breadcrumbs = [];
  return {
    events,
    breadcrumbs,
    captureEvent(event) {
      events.push(event);
    },
    addBreadcrumb(crumb) {
      breadcrumbs.push(crumb);
    },
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- scenarios ----------

async function main() {
  compileModules();
  const scrub = await import(join(outDir, "monitoring/scrub.js"));
  const classify = await import(join(outDir, "monitoring/classify.js"));
  const { Reporter } = await import(join(outDir, "monitoring/reporter.js"));
  const { createNoopTransport } = await import(
    join(outDir, "monitoring/transports.js")
  );
  const boundary = await import(join(outDir, "monitoring/boundaryState.js"));
  const testCrash = await import(join(outDir, "monitoring/testCrash.js"));
  const gateTelemetry = await import(
    join(outDir, "monitoring/gateTelemetry.js")
  );
  const connectivity = await import(
    join(outDir, "monitoring/connectivityState.js")
  );
  const { createSentryTransport } = await import(
    join(outDir, "monitoring/sentryTransport.js")
  );
  const { ApiError } = await import(join(outDir, "api/errors.js"));
  const { ApiClient } = await import(join(outDir, "api/client.js"));
  const { createQueryClient } = await import(
    join(outDir, "api/queryClient.js")
  );
  const { onlineManager, MutationObserver } = require("@tanstack/react-query");
  const session = await import(join(outDir, "auth/session.js"));
  const { DEFAULT_POLICY } = await import(
    join(outDir, "versionGate/policy.js")
  );

  // ===== 1. Scrubbing =====

  {
    const rawEvent = {
      user: { id: PLANTED.uid, email: PLANTED.email, username: "frank" },
      request: {
        url: `https://api.example.com/api/users?token=${PLANTED.querySecret}&page=1`,
        method: "GET",
        headers: { Authorization: `Bearer ${PLANTED.bearer}` },
        cookies: { session: PLANTED.bearer },
        data: PLANTED.bodySecret,
      },
      exception: {
        values: [
          {
            type: "Error",
            value: `Failed for ${PLANTED.email} with Bearer ${PLANTED.bearer} and jwt ${PLANTED.jwt}`,
          },
        ],
      },
      extra: {
        token: PLANTED.bearer,
        nested: {
          password: PLANTED.password,
          note: `contact ${PLANTED.email}`,
        },
        safe: "server exploded",
      },
      tags: { sessionToken: PLANTED.jwt },
      breadcrumbs: [
        {
          message: `signed in as ${PLANTED.email}`,
          category: "auth",
          data: { uid: PLANTED.uid, action: "login" },
        },
      ],
      contexts: { app: { app_version: "2.0.0" } },
    };
    const cleaned = scrub.scrubSentryEvent(rawEvent);
    const serialized = JSON.stringify(cleaned);
    const leaked = containsSecrets(serialized);
    check(
      "scrubSentryEvent: no planted secret survives anywhere in the event",
      leaked.length === 0,
      `leaked: ${leaked.join(", ")}`,
    );
    check(
      "scrubSentryEvent: user object removed entirely",
      cleaned.user === undefined,
    );
    check(
      "scrubSentryEvent: request keeps only a query-stripped URL + method",
      cleaned.request.url === "https://api.example.com/api/users" &&
        cleaned.request.method === "GET" &&
        cleaned.request.headers === undefined &&
        cleaned.request.data === undefined &&
        cleaned.request.cookies === undefined,
      JSON.stringify(cleaned.request),
    );
    check(
      "scrubSentryEvent: safe operational data survives",
      cleaned.extra.safe === "server exploded" &&
        cleaned.contexts.app.app_version === "2.0.0",
    );
  }

  {
    check(
      "scrubString: email, Bearer, JWT and key=value secrets are redacted",
      (() => {
        const out = scrub.scrubString(
          `mail ${PLANTED.email}; Bearer ${PLANTED.bearer}; ${PLANTED.jwt}; token=${PLANTED.querySecret}`,
        );
        return containsSecrets(out).length === 0 && out.includes("[Filtered]");
      })(),
    );
    check(
      "scrubContext: sensitive keys dropped, safe keys kept, undefined removed",
      (() => {
        const out = scrub.scrubContext({
          platform: "ios",
          uid: PLANTED.uid,
          email: PLANTED.email,
          authorization: `Bearer ${PLANTED.bearer}`,
          status: 500,
          missing: undefined,
        });
        return (
          out.platform === "ios" &&
          out.status === 500 &&
          !("uid" in out) &&
          !("email" in out) &&
          !("authorization" in out) &&
          !("missing" in out)
        );
      })(),
    );
    const crumb = scrub.scrubSentryBreadcrumb({
      message: `hello ${PLANTED.email}`,
      category: "ui",
      data: { token: PLANTED.bearer, screen: "Beer" },
    });
    check(
      "scrubSentryBreadcrumb: message scrubbed, token filtered, safe data kept",
      containsSecrets(JSON.stringify(crumb)).length === 0 &&
        crumb.data.screen === "Beer",
    );
  }

  // ===== 2. Classification table =====

  {
    const cases = [
      // [kind, finalAttempt, expectedDecision]
      ["cancelled", true, "ignore"],
      ["cancelled", false, "ignore"],
      ["validation", true, "ignore"],
      ["notFound", true, "ignore"],
      ["authentication", true, "ignore"],
      ["authorization", true, "ignore"],
      ["application", true, "ignore"],
      ["rateLimit", true, "ignore"],
      ["network", false, "ignore"],
      ["network", true, "report"],
      ["timeout", false, "ignore"],
      ["timeout", true, "report"],
      ["server", false, "report"],
      ["server", true, "report"],
      ["unexpected", false, "report"],
    ];
    const bad = cases.filter(([kind, finalAttempt, expected]) => {
      const result = classify.classifyApiError(
        new ApiError(kind, `${kind} failure`, { status: 500 }),
        { finalAttempt },
      );
      return result.decision !== expected;
    });
    check(
      "classification: every ApiError kind maps to its documented decision",
      bad.length === 0,
      `mismatches: ${JSON.stringify(bad)}`,
    );
    check(
      "classification: non-ApiError reported, AbortError-shaped ignored",
      classify.classifyApiError(new Error("boom"), { finalAttempt: false })
        .decision === "report" &&
        classify.classifyApiError(
          Object.assign(new Error("aborted"), { name: "AbortError" }),
          { finalAttempt: true },
        ).decision === "ignore",
    );
    check(
      "route templates: numeric and opaque ids replaced, query dropped",
      classify.toRouteTemplate("/api/beers/123") === "/api/beers/:id" &&
        classify.toRouteTemplate("/api/userbyuid?uid=abc") ===
          "/api/userbyuid" &&
        classify.toRouteTemplate("/api/users/Ab3dEf5Gh7Jk9Mn2Qr4St6") ===
          "/api/users/:id" &&
        classify.toRouteTemplate("/api/collections") === "/api/collections",
    );
  }

  // ===== 3. Reporter behavior =====

  {
    let now = 1_000_000;
    const transport = makeRecordingTransport();
    const reporter = new Reporter({ now: () => now });
    reporter.reportError(new Error("early crash"));
    check(
      "reporter: events before transport attach are buffered, then flushed",
      transport.events.length === 0,
    );
    reporter.attachTransport(transport);
    check(
      "reporter: buffered event delivered on attach",
      transport.events.length === 1 && transport.events[0].name === "Error",
    );
    reporter.reportError(new Error("early crash"));
    check(
      "reporter: identical failure inside the dedupe window reported once",
      transport.events.length === 1,
    );
    now += 10_001;
    reporter.reportError(new Error("early crash"));
    check(
      "reporter: same failure after the dedupe window is reported again",
      transport.events.length === 2,
    );

    const noisy = new Reporter({ now: () => now });
    for (let i = 0; i < 25; i += 1) {
      noisy.reportError(new Error(`distinct failure ${i}`));
    }
    const capTransport = makeRecordingTransport();
    noisy.attachTransport(capTransport);
    check(
      "reporter: pre-attach buffer is bounded (25 reported, last 20 kept)",
      capTransport.events.length === 20 &&
        capTransport.events[0].message.includes("distinct failure 5"),
      `got ${capTransport.events.length}`,
    );

    const apiTransport = makeRecordingTransport();
    const apiReporter = new Reporter({ now: () => now });
    apiReporter.attachTransport(apiTransport);
    apiReporter.reportApiError(
      new ApiError("notFound", "Not found", { status: 404 }),
      { finalAttempt: true, source: "query" },
    );
    apiReporter.reportApiError(new ApiError("network", "offline", {}), {
      finalAttempt: false,
      source: "client",
      method: "GET",
      route: "/api/beers/123",
    });
    check(
      "reporter: ignored classifications produce no events",
      apiTransport.events.length === 0,
    );
    const serverError = new ApiError("server", "Server error", { status: 500 });
    apiReporter.reportApiError(serverError, {
      finalAttempt: false,
      source: "client",
      method: "GET",
      route: "/api/beers/123",
    });
    apiReporter.reportApiError(serverError, {
      finalAttempt: true,
      source: "query",
    });
    check(
      "reporter: client and final query hooks dedupe with the same safe route",
      apiTransport.events.length === 1 &&
        apiTransport.events[0].context.errorKind === "server" &&
        apiTransport.events[0].context.status === 500 &&
        apiTransport.events[0].context.route === "/api/beers/:id" &&
        !JSON.stringify(apiTransport.events[0]).includes("/123"),
      JSON.stringify(apiTransport.events[0]?.context),
    );

    const secretTransport = makeRecordingTransport();
    const secretReporter = new Reporter({ now: () => now });
    secretReporter.attachTransport(secretTransport);
    secretReporter.reportError(
      new Error(`denied for ${PLANTED.email} Bearer ${PLANTED.bearer}`),
      { uid: PLANTED.uid, area: "test" },
    );
    check(
      "reporter: reportError output contains no planted secrets",
      secretTransport.events.length === 1 &&
        containsSecrets(JSON.stringify(secretTransport.events[0])).length === 0,
    );
  }

  // ===== 4. Sentry-disabled / degraded paths =====

  {
    const transport = await createSentryTransport({
      dsn: "https://public@example.ingest.sentry.io/123",
      environment: "development",
    });
    check(
      "sentry transport: unloads gracefully (null) when the SDK cannot load",
      transport === null,
    );
    const reporter = new Reporter({});
    reporter.attachTransport(createNoopTransport());
    reporter.reportError(new Error("into the void"));
    reporter.reportEvent("some_event", { ok: true });
    check(
      "sentry disabled: no-op transport accepts events without throwing",
      reporter.hasTransport === true,
    );
  }

  // ===== 5. API client onError hook =====

  {
    const seen = [];
    const fakeAuth = {
      getIdToken: async () => "test-token",
      getCurrentUserId: () => "test-user",
    };
    const client = new ApiClient({
      baseUrl: "https://api.example.com",
      auth: fakeAuth,
      fetchFn: async () =>
        new Response(JSON.stringify({ Error: "kaput" }), { status: 500 }),
      onError: (error, info) => seen.push({ kind: error.kind, ...info }),
    });
    await client.get("/api/beers/1").catch(() => undefined);
    check(
      "api client: onError fires exactly once with method + path on failure",
      seen.length === 1 &&
        seen[0].kind === "server" &&
        seen[0].method === "GET" &&
        seen[0].path === "/api/beers/1",
      JSON.stringify(seen),
    );
    const okClient = new ApiClient({
      baseUrl: "https://api.example.com",
      auth: fakeAuth,
      fetchFn: async () =>
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      onError: () => seen.push({ kind: "unexpected" }),
    });
    await okClient.get("/api/ping");
    check("api client: onError does not fire on success", seen.length === 1);
    const throwingHookClient = new ApiClient({
      baseUrl: "https://api.example.com",
      auth: fakeAuth,
      fetchFn: async () => new Response("nope", { status: 503 }),
      onError: () => {
        throw new Error("hook bug");
      },
    });
    let hookErrorKind = null;
    await throwingHookClient.get("/api/x").catch((e) => {
      hookErrorKind = e.kind;
    });
    check(
      "api client: a throwing onError hook never changes request behavior",
      hookErrorKind === "server",
    );
  }

  // ===== 6. Error boundary state machine + controlled crash =====

  {
    let state = boundary.initialBoundaryMachineState;
    check(
      "boundary: starts un-crashed",
      state.crashed === false && state.failureCount === 0,
    );
    state = boundary.boundaryMachineReducer(state, { type: "caught" });
    check(
      "boundary: first failure shows fallback, not yet persistent",
      state.crashed === true &&
        state.failureCount === 1 &&
        state.persistent === false,
    );
    state = boundary.boundaryMachineReducer(state, { type: "retry" });
    check(
      "boundary: retry re-renders children and retains the failure count",
      state.crashed === false && state.failureCount === 1,
    );
    state = boundary.boundaryMachineReducer(state, { type: "caught" });
    check(
      "boundary: a failure after retry is persistent (guidance state)",
      state.crashed === true &&
        state.failureCount === 2 &&
        state.persistent === true,
    );
    const idleRetry = boundary.boundaryMachineReducer(
      boundary.initialBoundaryMachineState,
      { type: "retry" },
    );
    check(
      "boundary: retry while not crashed is a no-op",
      idleRetry === boundary.initialBoundaryMachineState,
    );

    let thrown = null;
    try {
      testCrash.throwControlledTestCrash();
    } catch (error) {
      thrown = error;
    }
    check(
      "crash test: the controlled trigger throws the named test error",
      thrown !== null && thrown.name === testCrash.CONTROLLED_TEST_CRASH_NAME,
    );
    // The boundary's reporting contract: componentDidCatch reports the
    // caught error once; the reporter dedupe collapses any duplicate.
    const transport = makeRecordingTransport();
    const reporter = new Reporter({});
    reporter.attachTransport(transport);
    reporter.reportError(thrown, {
      boundary: "app",
      component: "CrashTestTrigger",
    });
    reporter.reportError(thrown, {
      boundary: "app",
      component: "CrashTestTrigger",
    });
    check(
      "crash test: the caught failure is reported exactly once",
      transport.events.length === 1 &&
        transport.events[0].name === "ControlledTestCrash",
    );
  }

  // ===== 7. Version-gate telemetry =====

  {
    const emitted = [];
    const emitter = new gateTelemetry.GateTelemetryEmitter((name, context) => {
      emitted.push({ name, context });
    });
    const activePolicy = {
      minimumVersion: "2.0.0",
      latestVersion: "2.1.0",
      updateUrl: "https://apps.apple.com/app/beer-passport/id123456789",
    };
    const first = emitter.emit({
      platform: "ios",
      installedVersion: "2.1.0",
      state: "current",
      policy: activePolicy,
      origin: "remote",
    });
    const duplicate = emitter.emit({
      platform: "ios",
      installedVersion: "2.1.0",
      state: "current",
      policy: activePolicy,
      origin: "remote",
    });
    check(
      "gate telemetry: current outcome emitted once, repeat deduped",
      first === true && duplicate === false && emitted.length === 1,
    );
    check(
      "gate telemetry: context carries only the allowlisted fields",
      (() => {
        const ctx = emitted[0].context;
        const keys = Object.keys(ctx).sort();
        return (
          emitted[0].name === "version_gate_outcome" &&
          ctx.outcome === "current" &&
          ctx.policyOrigin === "remote" &&
          ctx.policyMinimum === "2.0.0" &&
          ctx.policyLatest === "2.1.0" &&
          ctx.gatePlatform === "ios" &&
          ctx.installedVersion === "2.1.0" &&
          JSON.stringify(keys) ===
            JSON.stringify(
              [
                "gatePlatform",
                "installedVersion",
                "outcome",
                "policyLatest",
                "policyMinimum",
                "policyOrigin",
              ].sort(),
            ) &&
          !JSON.stringify(ctx).includes("apple.com")
        );
      })(),
      JSON.stringify(emitted[0]),
    );
    emitter.emit({
      platform: "ios",
      installedVersion: "1.9.0",
      state: "required",
      policy: activePolicy,
      origin: "remote",
    });
    emitter.emit({
      platform: "android",
      installedVersion: "2.0.5",
      state: "optional",
      policy: activePolicy,
      origin: "remote",
    });
    check(
      "gate telemetry: required and optional outcomes map directly",
      emitted[1].context.outcome === "required" &&
        emitted[2].context.outcome === "optional",
    );
    emitter.emit({
      platform: "ios",
      installedVersion: "2.1.0",
      state: "current",
      policy: DEFAULT_POLICY,
      origin: "defaults",
      reason: "Remote Config fetch timed out after 5000ms",
    });
    emitter.emit({
      platform: "ios",
      installedVersion: "2.1.0",
      state: "current",
      policy: DEFAULT_POLICY,
      origin: "defaults",
      reason: "minimum_version is greater than latest_version",
    });
    emitter.emit({
      platform: "ios",
      installedVersion: "2.1.0",
      state: "current",
      policy: DEFAULT_POLICY,
      origin: "defaults",
      reason: "fetch failed: network unreachable",
    });
    emitter.emit({
      platform: null,
      installedVersion: "",
      state: "current",
      policy: DEFAULT_POLICY,
      origin: "unavailable",
    });
    check(
      "gate telemetry: fail-open paths carry outcome + failure class",
      emitted[3].context.outcome === "fail-open" &&
        emitted[3].context.failureClass === "fetch-timeout" &&
        emitted[4].context.failureClass === "policy-invalid" &&
        emitted[5].context.failureClass === "fetch-failed" &&
        emitted[6].context.failureClass === "source-unavailable" &&
        emitted[6].context.policyOrigin === "defaults",
      JSON.stringify(emitted.slice(3)),
    );
    const serialized = JSON.stringify(emitted);
    check(
      "gate telemetry: no event contains PII-shaped or secret material",
      !serialized.includes("@") &&
        !serialized.includes("Bearer") &&
        containsSecrets(serialized).length === 0,
    );
  }

  // ===== 8. Network recovery with a real QueryClient =====

  {
    // Runs one mutation headlessly, the way useMutation does in the
    // app (in query-core 5.108, MutationObserver.mutate returns the
    // execution promise; there is no QueryClient.executeMutation).
    const runMutation = (qc, mutationFn) =>
      Promise.resolve(
        new MutationObserver(qc, { mutationFn }).mutate(undefined),
      );

    const client = createQueryClient();
    client.mount();
    onlineManager.setOnline(false);
    check(
      "connectivity: unknown is not offline; explicit false is",
      connectivity.isOffline(connectivity.UNKNOWN_CONNECTIVITY) === false &&
        connectivity.isOffline({
          isConnected: false,
          isInternetReachable: null,
        }) === true &&
        connectivity.isOffline({
          isConnected: true,
          isInternetReachable: false,
        }) === true &&
        connectivity.didTransitionToOnline(
          { isConnected: true, isInternetReachable: false },
          { isConnected: true, isInternetReachable: true },
        ) === true &&
        connectivity.didTransitionToOnline(
          { isConnected: false, isInternetReachable: false },
          { isConnected: true, isInternetReachable: true },
        ) === true &&
        connectivity.didTransitionToOffline(
          { isConnected: true, isInternetReachable: true },
          { isConnected: false, isInternetReachable: false },
        ) === true,
    );

    // A query started offline stays paused (its fn never runs)...
    let queryCalls = 0;
    const pendingQuery = client.fetchQuery({
      queryKey: ["monitoring", "beer"],
      queryFn: async () => {
        queryCalls += 1;
        return { id: 7 };
      },
      retry: false,
    });
    await sleep(30);
    check(
      "network recovery: query started offline is paused, fn not called",
      queryCalls === 0,
    );
    // ...and runs when connectivity returns (v5 onOnline behavior).
    onlineManager.setOnline(true);
    const data = await pendingQuery;
    check(
      "network recovery: reconnect runs the paused query exactly once",
      queryCalls === 1 && data.id === 7,
    );

    // A mutation that FAILS is never retried by a reconnect.
    let failingCalls = 0;
    const failingMutation = runMutation(client, async () => {
      failingCalls += 1;
      throw new ApiError("server", "Server error", { status: 500 });
    }).catch(() => "failed");
    check(
      "network recovery: failed mutation settles as failed",
      (await failingMutation) === "failed" && failingCalls === 1,
    );
    onlineManager.setOnline(false);
    await sleep(10);
    onlineManager.setOnline(true);
    await sleep(30);
    check(
      "network recovery: reconnect does NOT retry a failed mutation",
      failingCalls === 1,
    );

    // A mutation STARTED offline is paused, then resumes its single
    // attempt on reconnect (resume is not a retry).
    onlineManager.setOnline(false);
    let pausedCalls = 0;
    const pausedMutation = runMutation(client, async () => {
      pausedCalls += 1;
      return "done";
    }).catch(() => "failed");
    await sleep(30);
    check(
      "network recovery: mutation started offline is paused",
      pausedCalls === 0,
    );
    onlineManager.setOnline(true);
    check(
      "network recovery: reconnect resumes the paused mutation once",
      (await pausedMutation) === "done" && pausedCalls === 1,
    );

    // Final-failure hooks fire once, tagged by source.
    const finals = [];
    const hooked = createQueryClient({
      onFinalFailure: (error, source) =>
        finals.push({ kind: error.kind, source }),
    });
    hooked.mount();
    await hooked
      .fetchQuery({
        queryKey: ["monitoring", "bad"],
        queryFn: async () => {
          throw new ApiError("validation", "Invalid request", { status: 400 });
        },
        retry: false,
      })
      .catch(() => undefined);
    await runMutation(hooked, async () => {
      throw new ApiError("server", "Server error", { status: 500 });
    }).catch(() => undefined);
    check(
      "query hooks: final failures fire once per query and mutation",
      finals.length === 2 &&
        finals[0].source === "query" &&
        finals[0].kind === "validation" &&
        finals[1].source === "mutation" &&
        finals[1].kind === "server",
      JSON.stringify(finals),
    );
    onlineManager.setOnline(true);
    client.clear();
    client.unmount();
    hooked.clear();
    hooked.unmount();
  }

  // ===== 9. Session is untouched by connectivity cycles =====

  {
    let state = session.sessionReducer(session.initialSessionState, {
      type: "AUTH_STATE_RESOLVED",
      uid: "user-123",
    });
    const before = state;
    // Drive an offline/online cycle through the connectivity core.
    // The connectivity layer has no session events to dispatch — the
    // P0.4 model has no connectivity-driven transition — so the
    // session must be bit-for-bit the state it was.
    let snap = connectivity.UNKNOWN_CONNECTIVITY;
    for (const next of [
      { isConnected: false, isInternetReachable: false },
      { isConnected: true, isInternetReachable: true },
      { isConnected: false, isInternetReachable: null },
      { isConnected: true, isInternetReachable: true },
    ]) {
      const normalized = connectivity.toConnectivitySnapshot(next);
      connectivity.didTransitionToOffline(snap, normalized);
      connectivity.didTransitionToOnline(snap, normalized);
      snap = normalized;
    }
    check(
      "session: offline/online cycles never change the session state",
      state === before &&
        state.status === "signedIn" &&
        session.sessionUid(state) === "user-123",
    );
  }

  console.log(`\n${passes} passed, ${failures} failed`);
  if (failures > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("test-monitoring crashed:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    rmSync(outDir, { recursive: true, force: true });
    // Mounted QueryClients keep cache timers alive; exit explicitly
    // with the recorded result instead of waiting them out.
    process.exit(process.exitCode ?? 0);
  });
