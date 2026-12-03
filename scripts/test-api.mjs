#!/usr/bin/env node
/**
 * API client + TanStack Query scenario tests (P0.3).
 *
 * The data-layer modules under test (api/client.ts, api/queryClient.ts,
 * api/cacheIsolation.ts, features/beers/*) are dependency-injected and
 * free of React Native / Firebase imports by design, so they compile
 * standalone with the project's TypeScript compiler and run headlessly
 * against a mock fetch transport. No network, no Firebase, no device.
 *
 * Run: npm run test:api
 */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-api-test");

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
      "api/client.ts",
      "api/queryClient.ts",
      "api/cacheIsolation.ts",
      "features/beers/api.ts",
      "features/beers/mutations.ts",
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

// ---------- fixtures & mock transport ----------

const BEER = {
  id: 42,
  name: "Test IPA",
  brewery_id: 7,
  cat_id: 3,
  style_id: 9,
  abv: 6.5,
  ibu: 60,
  srm: 8,
  upc: "012345678905",
  filepath: "/img/42.png",
  descript: "A test beer",
  add_user: 1,
  last_mod: 123,
  brewery: { id: 7, name: "Test Brewing Co" },
  style: { id: 9, cat_id: 3, style_name: "American IPA" },
};

const USER_BEER = {
  id: 11,
  user_id: 5,
  beer_id: 42,
  liked: false,
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
};

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/** A fetch stub recording calls; handler(url, init, index) => Response. */
function makeFetch(handler) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init, calls.length - 1);
  };
  return { fetchFn, calls };
}

/** A fetch stub that stays pending until its signal aborts (like real fetch). */
function hangingFetch({ onStart, onAbort } = {}) {
  return (url, init) =>
    new Promise((_resolve, reject) => {
      onStart?.();
      init.signal.addEventListener("abort", () => {
        onAbort?.();
        reject(new DOMException("The operation was aborted", "AbortError"));
      });
    });
}

/**
 * A fetch stub whose headers resolve immediately but whose body never
 * delivers any data. The body read rejects with an AbortError when the
 * fetch signal aborts, exactly like a real fetch body stream, so a
 * client that disarms its timeout/abort handling once headers arrive
 * hangs forever against this stub.
 */
function stallingBodyFetch() {
  return (_url, init) =>
    Promise.resolve(
      new Response(
        new ReadableStream({
          start(controller) {
            init.signal.addEventListener("abort", () => {
              controller.error(
                new DOMException("The operation was aborted", "AbortError"),
              );
            });
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
}

function makeProvider(tokenOrFn) {
  const calls = [];
  return {
    calls,
    async getIdToken(forceRefresh = false) {
      calls.push(forceRefresh);
      return typeof tokenOrFn === "function"
        ? tokenOrFn(forceRefresh)
        : tokenOrFn;
    },
    getCurrentUserId() {
      return "firebase-uid-1";
    },
  };
}

async function expectApiError(name, promise, kind, extra) {
  try {
    await promise;
    check(name, false, "expected the promise to reject, but it resolved");
  } catch (error) {
    const ok =
      error &&
      error.name === "ApiError" &&
      error.kind === kind &&
      (!extra || extra(error));
    check(
      name,
      ok,
      `expected ApiError kind=${kind}, got ${error?.name}/${error?.kind}: ${error?.message}`,
    );
  }
}

// ---------- scenarios ----------

async function main() {
  compileModules();
  const { ApiClient } = await import(join(outDir, "api/client.js"));
  const { createQueryClient, shouldRetryQuery, queryRetryDelay } = await import(
    join(outDir, "api/queryClient.js")
  );
  const { ApiError } = await import(join(outDir, "api/errors.js"));
  const { createAuthCacheHandler } = await import(
    join(outDir, "api/cacheIsolation.js")
  );
  const { createBeersApi } = await import(join(outDir, "features/beers/api.js"));
  const { setUserBeerMutationOptions, removeUserBeerMutationOptions } =
    await import(join(outDir, "features/beers/mutations.js"));
  const { beerKeys, userKeys } = await import(
    join(outDir, "features/beers/keys.js")
  );
  const { MutationObserver } = await import("@tanstack/react-query");

  const baseUrl = "https://dev-api.beerpassport.example";

  // 1. Successful request: data returned, token header sent, query built.
  {
    const { fetchFn, calls } = makeFetch(() => jsonResponse(200, BEER));
    const client = new ApiClient({
      baseUrl,
      fetchFn,
      auth: makeProvider("token-abc"),
    });
    const beers = createBeersApi(client);
    const beer = await beers.getBeer(42);
    check(
      "successful request returns validated data with auth header",
      beer.id === 42 &&
        beer.brewery.name === "Test Brewing Co" &&
        calls.length === 1 &&
        calls[0].init.headers.Authorization === "Bearer token-abc" &&
        calls[0].url.includes("includeBrewery=true") &&
        calls[0].url.includes("includeStyle=true"),
      JSON.stringify(calls[0]),
    );
  }

  // 2. Missing token: fails before the network; no Bearer undefined, ever.
  {
    const { fetchFn, calls } = makeFetch(() => jsonResponse(200, BEER));
    const client = new ApiClient({
      baseUrl,
      fetchFn,
      auth: makeProvider(null),
    });
    await expectApiError(
      "missing token fails with authentication error and sends nothing",
      client.get("/api/beers/42"),
      "authentication",
    );
    check("missing token: transport never called", calls.length === 0);
  }

  // 3. 401 -> one force refresh -> one retry -> success.
  {
    const provider = makeProvider((force) =>
      force ? "new-token" : "old-token",
    );
    const { fetchFn, calls } = makeFetch((_url, _init, i) =>
      i === 0
        ? jsonResponse(401, { message: "Unauthorized" })
        : jsonResponse(200, BEER),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: provider });
    const beer = await client.get("/api/beers/42", {});
    check(
      "401 refreshes the token once and retries once",
      beer.id === 42 &&
        calls.length === 2 &&
        calls[0].init.headers.Authorization === "Bearer old-token" &&
        calls[1].init.headers.Authorization === "Bearer new-token" &&
        JSON.stringify(provider.calls) === "[false,true]",
      `calls=${calls.length} provider=${JSON.stringify(provider.calls)}`,
    );
  }

  // 4. 401 with a failed refresh surfaces the authentication error.
  {
    const provider = makeProvider((force) => {
      if (force) throw new Error("refresh failed in the SDK");
      return "old-token";
    });
    const { fetchFn, calls } = makeFetch(() =>
      jsonResponse(401, { message: "Unauthorized" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: provider });
    await expectApiError(
      "token refresh failure surfaces an authentication error",
      client.get("/api/beers/42"),
      "authentication",
    );
    check("token refresh failure: no second request sent", calls.length === 1);
  }

  // 5. 401 on a non-idempotent request without opt-in is not retried.
  {
    const provider = makeProvider((force) =>
      force ? "new-token" : "old-token",
    );
    const { fetchFn, calls } = makeFetch(() =>
      jsonResponse(401, { message: "Unauthorized" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: provider });
    await expectApiError(
      "401 on POST without opt-in is not retried",
      client.post("/api/userbeers/", { body: { beer_id: 42, liked: false } }),
      "authentication",
    );
    check("401 POST: exactly one request sent", calls.length === 1);
  }

  // 6-10. Status mapping, including the backend's { Error } bodies.
  {
    const cases = [
      [403, { Error: "This account is private" }, "authorization"],
      [404, { Error: "Beer not found" }, "notFound"],
      [400, { Error: "Missing beer_id, or liked" }, "validation"],
      [500, { Error: "Something went wrong" }, "server"],
    ];
    for (const [status, body, kind] of cases) {
      const { fetchFn } = makeFetch(() => jsonResponse(status, body));
      const client = new ApiClient({
        baseUrl,
        fetchFn,
        auth: makeProvider("t"),
      });
      await expectApiError(
        `HTTP ${status} maps to ${kind} with the server message`,
        client.get("/api/beers/42"),
        kind,
        (e) => e.status === status && e.serverMessage === body.Error,
      );
    }
  }

  // 11. 429 honors Retry-After.
  {
    const { fetchFn } = makeFetch(() =>
      jsonResponse(429, { Error: "Slow down" }, { "Retry-After": "2" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    await expectApiError(
      "HTTP 429 maps to rateLimit with parsed Retry-After",
      client.get("/api/beers/42"),
      "rateLimit",
      (e) => e.retryAfterMs === 2000,
    );
  }

  // 12. Application-level error inside an HTTP 200 body.
  {
    const { fetchFn } = makeFetch(() =>
      jsonResponse(200, { Error: "Something went wrong" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    await expectApiError(
      "HTTP 200 with { Error } body maps to application error",
      client.get("/api/beers/42"),
      "application",
      (e) => e.serverMessage === "Something went wrong",
    );
  }

  // 13. Malformed JSON on a 200.
  {
    const { fetchFn } = makeFetch(
      () =>
        new Response("<html>not json</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    await expectApiError(
      "malformed JSON response maps to validation error",
      client.get("/api/beers/42"),
      "validation",
    );
  }

  // 14. Schema validation failure (beer without required fields).
  {
    const { fetchFn } = makeFetch(() => jsonResponse(200, { id: "oops" }));
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    await expectApiError(
      "response failing the Zod schema maps to validation error",
      beers.getBeer(42),
      "validation",
    );
  }

  // 15. Network failure.
  {
    const { fetchFn } = makeFetch(() => {
      throw new TypeError("Network request failed");
    });
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    await expectApiError(
      "transport failure maps to network error",
      client.get("/api/beers/42"),
      "network",
    );
  }

  // 16. Timeout.
  {
    const client = new ApiClient({
      baseUrl,
      fetchFn: hangingFetch(),
      auth: makeProvider("t"),
      defaultTimeoutMs: 30,
    });
    await expectApiError(
      "request exceeding the timeout maps to timeout error",
      client.get("/api/beers/42"),
      "timeout",
    );
  }

  // 17. Caller cancellation.
  {
    const controller = new AbortController();
    const client = new ApiClient({
      baseUrl,
      fetchFn: hangingFetch(),
      auth: makeProvider("t"),
      defaultTimeoutMs: 60_000,
    });
    const promise = client.get("/api/beers/42", { signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    await expectApiError(
      "caller AbortSignal maps to cancelled error",
      promise,
      "cancelled",
    );
  }

  // 17b. Body stalls after headers: the configured timeout is still
  // armed during the body read and maps to a timeout error.
  {
    const client = new ApiClient({
      baseUrl,
      fetchFn: stallingBodyFetch(),
      auth: makeProvider("t"),
      defaultTimeoutMs: 30,
    });
    await expectApiError(
      "body stalling after headers maps to timeout error",
      client.get("/api/beers/42"),
      "timeout",
    );
  }

  // 17c. Body stalls after headers: a caller abort during the body
  // read maps to a cancelled error (not a timeout, not a hang).
  {
    const controller = new AbortController();
    const client = new ApiClient({
      baseUrl,
      fetchFn: stallingBodyFetch(),
      auth: makeProvider("t"),
      defaultTimeoutMs: 60_000,
    });
    const promise = client.get("/api/beers/42", { signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    await expectApiError(
      "caller abort during the body read maps to cancelled error",
      promise,
      "cancelled",
    );
  }

  // 18. getUserBeer maps the backend 404 to null (not tried yet).
  {
    const { fetchFn } = makeFetch(() =>
      jsonResponse(404, { Error: "User beer not found" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const result = await beers.getUserBeer(42);
    check("getUserBeer maps 404 to null", result === null);
  }

  // 19. setUserBeer sends the legacy body shape and returns the row.
  {
    const { fetchFn, calls } = makeFetch(() => jsonResponse(200, USER_BEER));
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const row = await beers.setUserBeer({
      beerId: 42,
      liked: true,
      collectionId: 9,
    });
    const sent = JSON.parse(calls[0].init.body);
    check(
      "setUserBeer posts { beer_id, liked, collection_id } and returns the row",
      row.id === 11 &&
        sent.beer_id === 42 &&
        sent.liked === true &&
        sent.collection_id === 9 &&
        calls[0].init.method === "POST",
      JSON.stringify(sent),
    );
  }

  // 20. Metadata header plumbing: an injected provider's headers are sent.
  {
    const { fetchFn, calls } = makeFetch(() => jsonResponse(200, BEER));
    const client = new ApiClient({
      baseUrl,
      fetchFn,
      auth: makeProvider("t"),
      metadataHeaders: () => ({ "X-Test-Metadata": "yes" }),
    });
    await client.get("/api/beers/42");
    check(
      "injected metadata headers are merged into requests",
      calls[0].init.headers["X-Test-Metadata"] === "yes",
    );
  }

  // 21. Retry policy: kinds and bounds.
  {
    const mk = (kind, extra = {}) => new ApiError(kind, "x", extra);
    const ok =
      shouldRetryQuery(0, mk("network")) === true &&
      shouldRetryQuery(1, mk("server")) === true &&
      shouldRetryQuery(2, mk("network")) === false &&
      shouldRetryQuery(0, mk("rateLimit", { retryAfterMs: 500 })) === true &&
      shouldRetryQuery(0, mk("authentication")) === false &&
      shouldRetryQuery(0, mk("authorization")) === false &&
      shouldRetryQuery(0, mk("notFound")) === false &&
      shouldRetryQuery(0, mk("validation")) === false &&
      shouldRetryQuery(0, mk("application")) === false &&
      shouldRetryQuery(0, mk("cancelled")) === false;
    check("query retry policy retries only transient kinds, max 2", ok);
    check(
      "retry delay honors Retry-After and backs off exponentially",
      queryRetryDelay(0, mk("rateLimit", { retryAfterMs: 2000 })) === 2000 &&
        queryRetryDelay(0, mk("network")) === 1000 &&
        queryRetryDelay(1, mk("network")) === 2000,
    );
  }

  // 22. Query caching: a second fetchQuery within staleTime does not refetch.
  {
    const { fetchFn, calls } = makeFetch(() => jsonResponse(200, BEER));
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    const options = {
      queryKey: beerKeys.detail(42),
      queryFn: ({ signal }) => beers.getBeer(42, { signal }),
    };
    await qc.fetchQuery(options);
    await qc.fetchQuery(options);
    check(
      "query caching: repeat fetchQuery within staleTime hits the cache",
      calls.length === 1,
      `transport calls=${calls.length}`,
    );
    await qc.invalidateQueries({ queryKey: beerKeys.detail(42) });
    await qc.fetchQuery(options);
    check(
      "query invalidation forces a refetch",
      calls.length === 2,
      `transport calls=${calls.length}`,
    );
    qc.clear();
  }

  // 23. Offline-style failure: network errors are retried, then surface.
  {
    let attempts = 0;
    const { fetchFn } = makeFetch(() => {
      attempts += 1;
      throw new TypeError("Network request failed");
    });
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    await expectApiError(
      "offline query fails after bounded retries",
      qc.fetchQuery({
        queryKey: beerKeys.detail(42),
        queryFn: ({ signal }) => beers.getBeer(42, { signal }),
      }),
      "network",
    );
    check(
      "offline query attempted 1 + 2 retries, no more",
      attempts === 3,
      `attempts=${attempts}`,
    );
    qc.clear();
  }

  // 24. Connectivity recovery: one network failure, then success.
  {
    let attempts = 0;
    const { fetchFn } = makeFetch(() => {
      attempts += 1;
      if (attempts === 1) throw new TypeError("Network request failed");
      return jsonResponse(200, BEER);
    });
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    const beer = await qc.fetchQuery({
      queryKey: beerKeys.detail(42),
      queryFn: ({ signal }) => beers.getBeer(42, { signal }),
    });
    check(
      "query recovers when connectivity returns",
      beer.id === 42 && attempts === 2,
      `attempts=${attempts}`,
    );
    qc.clear();
  }

  // 25. Optimistic update rolls back when the mutation fails.
  {
    const { fetchFn } = makeFetch(() =>
      jsonResponse(500, { Error: "Something went wrong" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    const uid = "firebase-uid-1";
    const key = userKeys.userBeer(uid, 42);
    qc.setQueryData(key, USER_BEER);
    const observer = new MutationObserver(
      qc,
      setUserBeerMutationOptions(beers, qc, uid),
    );
    await observer
      .mutate({ beerId: 42, liked: true })
      .catch(() => undefined);
    const after = qc.getQueryData(key);
    check(
      "failed mutation rolls back the optimistic liked flip",
      after && after.liked === false && after.id === 11,
      JSON.stringify(after),
    );
    qc.clear();
  }

  // 26. Successful mutation stores the server row and invalidates derived caches.
  {
    const updated = { ...USER_BEER, liked: true };
    let triedListCalls = 0;
    const { fetchFn } = makeFetch((url) => {
      if (url.includes("/api/triedbeers/")) {
        triedListCalls += 1;
        return jsonResponse(200, [BEER]);
      }
      return jsonResponse(200, updated);
    });
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    const uid = "firebase-uid-1";
    const key = userKeys.userBeer(uid, 42);
    qc.setQueryData(key, USER_BEER);
    // Seed a derived list cache through a real query so invalidation is observable.
    const listOptions = {
      queryKey: userKeys.triedBeers(uid),
      queryFn: async () => {
        const res = await fetchFn(`${baseUrl}/api/triedbeers/5`, {});
        return res.json();
      },
    };
    await qc.fetchQuery(listOptions);
    const observer = new MutationObserver(
      qc,
      setUserBeerMutationOptions(beers, qc, uid),
    );
    await observer.mutate({ beerId: 42, liked: true });
    const stored = qc.getQueryData(key);
    check(
      "successful mutation stores the server-authoritative row",
      stored && stored.liked === true && stored.id === 11,
      JSON.stringify(stored),
    );
    await qc.fetchQuery(listOptions);
    check(
      "successful mutation invalidates derived user caches",
      triedListCalls === 2,
      `triedListCalls=${triedListCalls}`,
    );
    qc.clear();
  }

  // 27. Un-try optimistically clears, then rolls back on failure.
  {
    const { fetchFn } = makeFetch(() =>
      jsonResponse(500, { Error: "Something went wrong" }),
    );
    const client = new ApiClient({ baseUrl, fetchFn, auth: makeProvider("t") });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    const uid = "firebase-uid-1";
    const key = userKeys.userBeer(uid, 42);
    qc.setQueryData(key, USER_BEER);
    const observer = new MutationObserver(
      qc,
      removeUserBeerMutationOptions(beers, qc, uid),
    );
    await observer.mutate(42).catch(() => undefined);
    const after = qc.getQueryData(key);
    check(
      "failed un-try rolls back the optimistic clear",
      after && after.id === 11,
      JSON.stringify(after),
    );
    qc.clear();
  }

  // 28. Cache isolation on account switch; first sighting does not clear.
  {
    const qc = createQueryClient();
    const handler = createAuthCacheHandler(qc);
    const keyA = userKeys.userBeer("uid-a", 42);
    qc.setQueryData(keyA, USER_BEER);
    handler.handleAuthChange("uid-a"); // first call: records only
    check(
      "first auth sighting does not clear the cache",
      qc.getQueryData(keyA)?.id === 11,
    );
    handler.handleAuthChange("uid-b"); // account switch
    check(
      "account switch clears the previous user's cache",
      qc.getQueryData(keyA) === undefined &&
        qc.getQueryData(userKeys.userBeer("uid-b", 42)) === undefined,
    );
    qc.clear();
  }

  // 29. A late response from the previous session never lands in cache.
  {
    let abortSeen = false;
    let markStarted;
    const started = new Promise((resolve) => {
      markStarted = resolve;
    });
    const client = new ApiClient({
      baseUrl,
      fetchFn: hangingFetch({
        onStart: () => markStarted(),
        onAbort: () => {
          abortSeen = true;
        },
      }),
      auth: makeProvider("t"),
    });
    const beers = createBeersApi(client);
    const qc = createQueryClient();
    const handler = createAuthCacheHandler(qc);
    handler.handleAuthChange("uid-a");
    const keyA = userKeys.userBeer("uid-a", 42);
    const pending = qc.fetchQuery({
      queryKey: keyA,
      queryFn: ({ signal }) => beers.getUserBeer(42, { signal }),
      retry: false,
    });
    // Wait until the request is genuinely in flight, then switch users.
    await started;
    handler.handleAuthChange("uid-b");
    let rejected = false;
    await pending.catch(() => {
      rejected = true;
    });
    check(
      "late response from previous session is cancelled and never cached",
      rejected &&
        abortSeen &&
        qc.getQueryData(keyA) === undefined &&
        qc.getQueryData(userKeys.userBeer("uid-b", 42)) === undefined,
      `rejected=${rejected} abortSeen=${abortSeen}`,
    );
    qc.clear();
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
  console.error(`\n${failures} API scenario(s) failed (${passes} passed).`);
  process.exit(1);
}
console.log(`\nAll ${passes} API scenarios passed.`);
