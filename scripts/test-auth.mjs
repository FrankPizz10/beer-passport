#!/usr/bin/env node
/**
 * Auth lifecycle scenario tests (P0.4).
 *
 * The modules under test are dependency-injected and free of React
 * Native / Firebase imports by design, so they compile standalone with
 * the project's TypeScript compiler and run headlessly:
 *
 * - `auth/session.ts` — the explicit session state machine;
 * - `auth/profile.ts` — profile loading separated from identity;
 * - `auth/deletion.ts` — account deletion orchestration (all
 *   dependencies faked; NO live account is ever touched), including
 *   the P1 review fixes: UID binding with sign-out/account-switch
 *   race scenarios, explicit stage-persistence failure handling, and
 *   single-flight entry points under concurrent calls;
 * - `api/client.ts` + `api/cacheIsolation.ts` + `api/queryClient.ts` —
 *   the P0.3 layer, exercised for the expired-token, outage, sign-out,
 *   and account-switch coordination the session model relies on.
 * - `auth/providers.ts` — the P0.9 social sign-in orchestration
 *   (Google/Apple exchange, cancellation, account linking and
 *   duplicate-account recovery, nonce handling, sign-out) against
 *   fake provider/Firebase dependencies;
 * - `auth/provisioning.ts` — the P0.9 recoverable, idempotent
 *   profile provisioning (including the verified server contract for
 *   a repeat POST) against a fake API surface.
 *
 * Run: npm run test:auth
 */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-auth-test");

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
      "auth/session.ts",
      "auth/profile.ts",
      "auth/deletion.ts",
      "auth/providers.ts",
      "auth/provisioning.ts",
      "api/client.ts",
      "api/queryClient.ts",
      "api/cacheIsolation.ts",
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

const PROFILE = { id: 5, uid: "uid-a", user_name: "alice", private: false };

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function firebaseError(code, message = code) {
  return Object.assign(new Error(message), { code });
}

/**
 * Fake deletion dependencies with call spies and an event order log.
 *
 * The fake session (`auth.currentUid`) is mutable mid-flow so race
 * scenarios can sign out or switch accounts at any point. Spies
 * record the `expectedUid` argument every destructive dependency was
 * invoked with, so tests can assert the flow's UID binding directly.
 */
function makeDeletionDeps(overrides = {}) {
  const events = [];
  const store = { value: null };
  const calls = { backend: 0, firebase: 0, reauth: 0 };
  const backendArgs = [];
  const firebaseArgs = [];
  const reauthArgs = [];
  const auth = {
    currentUid:
      overrides.initialUid === undefined ? "uid-a" : overrides.initialUid,
  };
  const deps = {
    getCurrentUid() {
      return auth.currentUid;
    },
    async deleteBackendAccount(expectedUid) {
      calls.backend += 1;
      backendArgs.push(expectedUid);
      events.push("backend");
      if (overrides.backendImpl) {
        return overrides.backendImpl(expectedUid, calls.backend);
      }
      if (overrides.backendError) throw overrides.backendError;
      return { uid: overrides.backendUid ?? "uid-a" };
    },
    async deleteFirebaseUser(expectedUid) {
      calls.firebase += 1;
      firebaseArgs.push(expectedUid);
      events.push("firebase");
      const impl = overrides.deleteFirebaseUser;
      if (impl) return impl(calls.firebase, expectedUid);
      return undefined;
    },
    async reauthenticateWithPassword(expectedUid, password) {
      calls.reauth += 1;
      reauthArgs.push(expectedUid);
      events.push("reauth");
      if (overrides.reauthImpl) {
        return overrides.reauthImpl(expectedUid, password);
      }
      if (overrides.reauthError) throw overrides.reauthError;
      if (password !== "correct-password") {
        throw firebaseError("auth/wrong-password", "Wrong password.");
      }
      return undefined;
    },
    hasPasswordProvider() {
      return overrides.hasPasswordProvider ?? true;
    },
    stageStore: {
      async getBackendDeletedUid() {
        if (overrides.stageReadImpl) return overrides.stageReadImpl();
        return store.value;
      },
      async setBackendDeletedUid(uid) {
        events.push("stage");
        if (overrides.stageWriteError) throw overrides.stageWriteError;
        if (overrides.onStageWrite) overrides.onStageWrite(uid);
        store.value = uid;
      },
      async clear() {
        events.push("stage-clear");
        store.value = null;
      },
    },
  };
  return {
    deps,
    calls,
    events,
    store,
    auth,
    backendArgs,
    firebaseArgs,
    reauthArgs,
  };
}

/** An ApiError-shaped authorization failure, as the typed client throws it. */
function apiAuthError() {
  return Object.assign(new Error("Unauthorized"), {
    name: "ApiError",
    kind: "authentication",
    status: 401,
  });
}

/** Wait until a condition holds (for mid-flight race scenarios). */
async function until(condition, tries = 100) {
  for (let i = 0; i < tries && !condition(); i += 1) {
    await new Promise((r) => setTimeout(r, 1));
  }
  if (!condition()) throw new Error("condition not reached in time");
}

/** A promise the test resolves by hand (for concurrency scenarios). */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** An error carrying a `code`, like Firebase/provider SDK errors. */
function codedError(code, extra = {}) {
  return Object.assign(new Error(code), { code }, extra);
}

/** An ApiError-shaped failure, like the typed client produces. */
function apiErrorShape(kind, status, serverMessage) {
  return Object.assign(new Error(serverMessage ?? kind), {
    kind,
    status,
    serverMessage,
  });
}

/**
 * Fake P0.9 provider-sign-in dependencies with call spies. The fake
 * Firebase session (`state.currentUid`) is mutable so scenarios can
 * perform the "existing method" sign-in between the account-exists
 * refusal and the link step.
 */
function makeProviderDeps(overrides = {}) {
  const calls = {
    googleSignIn: 0,
    appleSignIn: 0,
    googleExchange: 0,
    appleExchange: 0,
    link: 0,
    fetchMethods: 0,
    googleSignOut: 0,
    firebaseSignOut: 0,
    checkProfile: 0,
    nonce: 0,
  };
  const state = { currentUid: null };
  const seen = {};
  const deps = {
    google: {
      isConfigured: () => overrides.googleConfigured !== false,
      async signIn() {
        calls.googleSignIn += 1;
        if (overrides.googleImpl) return overrides.googleImpl();
        if (overrides.googleError) throw overrides.googleError;
        return {
          idToken: "google-id-token",
          email: "user@example.com",
          displayName: "Test User",
        };
      },
      async signOut() {
        calls.googleSignOut += 1;
        if (overrides.googleSignOutError) throw overrides.googleSignOutError;
      },
    },
    apple: {
      async isAvailable() {
        return overrides.appleAvailable !== false;
      },
      async signIn(hashedNonce) {
        calls.appleSignIn += 1;
        seen.appleHashedNonce = hashedNonce;
        if (overrides.appleImpl) return overrides.appleImpl(hashedNonce);
        if (overrides.appleError) throw overrides.appleError;
        return {
          identityToken: "apple-identity-token",
          email: null,
          fullName: null,
        };
      },
    },
    firebase: {
      async signInWithGoogle(idToken) {
        calls.googleExchange += 1;
        seen.googleIdToken = idToken;
        if (overrides.googleExchangeImpl)
          return overrides.googleExchangeImpl(idToken);
        if (overrides.googleExchangeError) throw overrides.googleExchangeError;
        state.currentUid = "uid-google";
        return {
          uid: "uid-google",
          email: "user@example.com",
          isNewUser: false,
        };
      },
      async signInWithApple(identityToken, rawNonce) {
        calls.appleExchange += 1;
        seen.appleIdentityToken = identityToken;
        seen.appleRawNonce = rawNonce;
        if (overrides.appleExchangeImpl)
          return overrides.appleExchangeImpl(identityToken, rawNonce);
        if (overrides.appleExchangeError) throw overrides.appleExchangeError;
        state.currentUid = "uid-apple";
        return {
          uid: "uid-apple",
          email: "user@privaterelay.appleid.com",
          isNewUser: true,
        };
      },
      async linkPendingCredential() {
        calls.link += 1;
        if (overrides.linkError) throw overrides.linkError;
        return { uid: state.currentUid };
      },
      async fetchSignInMethods() {
        calls.fetchMethods += 1;
        return overrides.signInMethods ?? ["password"];
      },
      getCurrentUid() {
        return state.currentUid;
      },
      async signOut() {
        calls.firebaseSignOut += 1;
        state.currentUid = null;
      },
    },
    nonce: {
      async generate() {
        calls.nonce += 1;
        return {
          rawNonce: "raw-nonce-value",
          hashedNonce: "hashed-nonce-value",
        };
      },
    },
    profile: {
      async checkProfile() {
        calls.checkProfile += 1;
        if (overrides.checkProfileError) throw overrides.checkProfileError;
        return overrides.profileStatus ?? "existing";
      },
    },
  };
  return { deps, calls, state, seen };
}

/** Fake P0.9 provisioning dependencies with call spies. */
function makeProvisionDeps(overrides = {}) {
  const calls = { create: 0, load: 0 };
  const deps = {
    async createProfile(input) {
      calls.create += 1;
      if (overrides.createImpl)
        return overrides.createImpl(input, calls.create);
      if (overrides.createError) throw overrides.createError;
      return {
        id: 7,
        uid: input.uid,
        user_name: input.userName,
        private: false,
      };
    },
    async loadProfile() {
      calls.load += 1;
      if (overrides.loadImpl) return overrides.loadImpl();
      if (overrides.loadError) throw overrides.loadError;
      return { id: 7, uid: "uid-a", user_name: "alice", private: false };
    },
  };
  return { deps, calls };
}

const PROVISION_INPUT = {
  uid: "uid-a",
  email: "a@example.com",
  userName: "alice",
  age: 30,
};

// ---------- scenarios ----------

async function main() {
  compileModules();
  const { sessionReducer, initialSessionState, sessionUid } = await import(
    join(outDir, "auth/session.js")
  );
  const { ProfileLoader, ProfileNotFoundError } = await import(
    join(outDir, "auth/profile.js")
  );
  const { AccountDeletionFlow } = await import(
    join(outDir, "auth/deletion.js")
  );
  const { ProviderSignInFlow } = await import(
    join(outDir, "auth/providers.js")
  );
  const { provisionProfile } = await import(
    join(outDir, "auth/provisioning.js")
  );
  const { ApiClient } = await import(join(outDir, "api/client.js"));
  const { createQueryClient } = await import(
    join(outDir, "api/queryClient.js")
  );
  const { createAuthCacheHandler } = await import(
    join(outDir, "api/cacheIsolation.js")
  );

  // ----- session state machine: cold start -----
  {
    check(
      "session: cold start begins in initializing",
      initialSessionState.status === "initializing",
    );
    const signedOut = sessionReducer(initialSessionState, {
      type: "AUTH_STATE_RESOLVED",
      uid: null,
    });
    check(
      "session: cold start with no user resolves to signedOut",
      signedOut.status === "signedOut",
    );
    const signedIn = sessionReducer(initialSessionState, {
      type: "AUTH_STATE_RESOLVED",
      uid: "uid-a",
    });
    check(
      "session: cold start with a stored user resolves to signedIn with its UID",
      signedIn.status === "signedIn" && sessionUid(signedIn) === "uid-a",
    );
  }

  // ----- session: initialization failure and recovery -----
  {
    let state = sessionReducer(initialSessionState, {
      type: "INITIALIZATION_FAILED",
      message: "boom",
    });
    check(
      "session: initialization failure surfaces as recoverableFailure",
      state.status === "recoverableFailure" && state.message === "boom",
    );
    state = sessionReducer(state, { type: "RETRY_INITIALIZATION" });
    check(
      "session: retry returns to initializing",
      state.status === "initializing",
    );
    state = sessionReducer(state, {
      type: "AUTH_STATE_RESOLVED",
      uid: "uid-a",
    });
    check(
      "session: observer report after retry recovers to signedIn",
      state.status === "signedIn" && sessionUid(state) === "uid-a",
    );
    const live = sessionReducer(state, {
      type: "INITIALIZATION_FAILED",
      message: "late failure",
    });
    check(
      "session: a late initialization failure never clobbers a live session",
      live.status === "signedIn" && sessionUid(live) === "uid-a",
    );
    const out = sessionReducer(state, {
      type: "AUTH_STATE_RESOLVED",
      uid: null,
    });
    check(
      "session: sign-out resolves to signedOut",
      out.status === "signedOut" && sessionUid(out) === null,
    );
  }

  // ----- profile separation: outage keeps the identity -----
  {
    let session = sessionReducer(initialSessionState, {
      type: "AUTH_STATE_RESOLVED",
      uid: "uid-a",
    });
    let backendDown = true;
    const loader = new ProfileLoader(async (uid) => {
      if (backendDown) throw new Error("network unreachable");
      return { ...PROFILE, uid };
    });
    loader.loadFor("uid-a");
    await new Promise((r) => setTimeout(r, 10));
    check(
      "profile: backend outage produces a retryable profile error",
      loader.getState().status === "error" && loader.getState().uid === "uid-a",
    );
    check(
      "profile: the SAME Firebase UID stays signed in during the outage",
      session.status === "signedIn" && sessionUid(session) === "uid-a",
    );
    backendDown = false;
    loader.retry();
    await new Promise((r) => setTimeout(r, 10));
    check(
      "profile: retry after recovery loads the profile, session untouched",
      loader.getState().status === "loaded" &&
        loader.getState().profile.user_name === "alice" &&
        session.status === "signedIn",
    );
  }

  // ----- profile: stale completions are dropped -----
  {
    let resolveA;
    const loader = new ProfileLoader(
      (uid) =>
        new Promise((resolve) => {
          if (uid === "uid-a") resolveA = () => resolve({ ...PROFILE, uid });
          else resolve({ ...PROFILE, uid, user_name: "bob" });
        }),
    );
    loader.loadFor("uid-a");
    loader.loadFor("uid-b"); // account switch before A resolves
    resolveA();
    await new Promise((r) => setTimeout(r, 10));
    check(
      "profile: a late profile for the previous account never lands",
      loader.getState().status === "loaded" &&
        loader.getState().uid === "uid-b",
    );
    loader.reset();
    check(
      "profile: reset on sign-out returns to idle",
      loader.getState().status === "idle",
    );
  }

  // ----- query cache coordination -----
  {
    const queryClient = createQueryClient();
    const handler = createAuthCacheHandler(queryClient);
    handler.handleAuthChange("uid-a"); // first sighting: records only
    queryClient.setQueryData(["user", "uid-a", "triedBeers"], [1, 2, 3]);
    handler.handleAuthChange("uid-a"); // same identity (e.g. profile retry)
    check(
      "cache: same-identity transitions (profile retry) do not clear the cache",
      queryClient.getQueryData(["user", "uid-a", "triedBeers"]) !== undefined,
    );
    handler.handleAuthChange(null); // sign-out
    check(
      "cache: sign-out cancels and clears user-scoped cache",
      queryClient.getQueryData(["user", "uid-a", "triedBeers"]) === undefined,
    );
    queryClient.clear();
  }

  {
    const queryClient = createQueryClient();
    const handler = createAuthCacheHandler(queryClient);
    handler.handleAuthChange("uid-a");
    let abortSeen = false;
    const inFlight = queryClient.fetchQuery({
      queryKey: ["user", "uid-a", "userBeer", 42],
      queryFn: ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            abortSeen = true;
            reject(new Error("aborted"));
          });
        }),
      retry: false,
    });
    inFlight.catch(() => undefined);
    handler.handleAuthChange("uid-b"); // account switch mid-flight
    await new Promise((r) => setTimeout(r, 10));
    check(
      "cache: account switch aborts the previous user's in-flight request",
      abortSeen === true,
    );
    check(
      "cache: account switch leaves nothing cached from the previous user",
      queryClient.getQueryData(["user", "uid-a", "userBeer", 42]) ===
        undefined &&
        queryClient.getQueryData(["user", "uid-b", "userBeer", 42]) ===
          undefined,
    );
    queryClient.clear();
  }

  // ----- expired token + outage through the real client -----
  {
    const providerCalls = [];
    const provider = {
      async getIdToken(forceRefresh = false) {
        providerCalls.push(forceRefresh);
        return forceRefresh ? "token-fresh" : "token-stale";
      },
      getCurrentUserId() {
        return "uid-a";
      },
    };
    const fetchFn = async (_url, init) => {
      const header = init.headers.Authorization ?? init.headers.authorization;
      if (header === "Bearer token-fresh") {
        return jsonResponse(200, { ok: true });
      }
      return jsonResponse(401, { message: "Unauthorized" });
    };
    const client = new ApiClient({
      baseUrl: "https://api.example.test",
      auth: provider,
      fetchFn,
    });
    const session = sessionReducer(initialSessionState, {
      type: "AUTH_STATE_RESOLVED",
      uid: "uid-a",
    });
    const data = await client.get("/api/userbyuid");
    check(
      "token: expired token recovers via one force-refresh and one retry",
      data.ok === true &&
        providerCalls.length === 2 &&
        providerCalls[0] === false &&
        providerCalls[1] === true,
      `providerCalls=${JSON.stringify(providerCalls)}`,
    );
    check(
      "token: the session stays signedIn with the same UID through recovery",
      session.status === "signedIn" && sessionUid(session) === "uid-a",
    );
  }

  {
    const provider = {
      async getIdToken(forceRefresh = false) {
        if (forceRefresh) throw new Error("refresh failed");
        return "token-stale";
      },
      getCurrentUserId() {
        return "uid-a";
      },
    };
    const fetchFn = async () => jsonResponse(401, { message: "Unauthorized" });
    const client = new ApiClient({
      baseUrl: "https://api.example.test",
      auth: provider,
      fetchFn,
    });
    let caught = null;
    try {
      await client.get("/api/userbyuid");
    } catch (error) {
      caught = error;
    }
    check(
      "token: refresh failure surfaces a typed authentication error (no silent sign-out)",
      caught?.name === "ApiError" && caught?.kind === "authentication",
      `got ${caught?.name}/${caught?.kind}`,
    );

    const outageClient = new ApiClient({
      baseUrl: "https://api.example.test",
      auth: {
        async getIdToken() {
          return "token-fresh";
        },
        getCurrentUserId() {
          return "uid-a";
        },
      },
      fetchFn: async () => {
        throw new TypeError("network request failed");
      },
    });
    caught = null;
    try {
      await outageClient.get("/api/userbyuid");
    } catch (error) {
      caught = error;
    }
    check(
      "outage: backend unreachability surfaces a typed network error",
      caught?.name === "ApiError" && caught?.kind === "network",
      `got ${caught?.name}/${caught?.kind}`,
    );
  }

  // ----- deletion: backend rejected, identity untouched -----
  {
    const { deps, calls } = makeDeletionDeps({
      backendError: new Error("Something went wrong"),
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: a rejected backend deletion stops the flow, retryable",
      flow.getState().status === "backendFailed",
    );
    check(
      "deletion: Firebase identity deletion is NOT attempted after backend failure",
      calls.firebase === 0,
    );
  }

  // ----- deletion: unverifiable backend response -----
  {
    const { deps, calls } = makeDeletionDeps({ backendUid: "someone-else" });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: a backend response for a different UID is treated as unverifiable",
      flow.getState().status === "backendFailed" && calls.firebase === 0,
    );
  }

  // ----- deletion: happy path ordering -----
  {
    const { deps, events, store } = makeDeletionDeps();
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: happy path completes",
      flow.getState().status === "complete",
    );
    check(
      "deletion: order is backend, stage persisted, identity, stage cleared",
      JSON.stringify(events) ===
        JSON.stringify(["backend", "stage", "firebase", "stage-clear"]) &&
        store.value === null,
      `events=${JSON.stringify(events)}`,
    );
  }

  // ----- deletion: partial failure, retry resumes at identity step -----
  {
    let failOnce = true;
    const { deps, calls, store } = makeDeletionDeps({
      deleteFirebaseUser: async () => {
        if (failOnce) {
          failOnce = false;
          throw new Error("network error during identity deletion");
        }
        return undefined;
      },
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: identity failure after backend success is a partialFailure state",
      flow.getState().status === "partialFailure" && store.value === "uid-a",
    );
    await flow.retry();
    check(
      "deletion: retry completes WITHOUT re-running the backend step",
      flow.getState().status === "complete" &&
        calls.backend === 1 &&
        calls.firebase === 2 &&
        store.value === null,
      `backend=${calls.backend} firebase=${calls.firebase}`,
    );
  }

  // ----- deletion: restart with a persisted stage skips the backend -----
  {
    const { deps, calls, store } = makeDeletionDeps();
    store.value = "uid-a"; // a previous run already deleted the backend row
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: a persisted stage resumes at the identity step only",
      flow.getState().status === "complete" &&
        calls.backend === 0 &&
        calls.firebase === 1,
    );
  }

  // ----- deletion: recent-login requirement -----
  {
    let recentLogin = true;
    const { deps, calls } = makeDeletionDeps({
      deleteFirebaseUser: async () => {
        if (recentLogin) {
          throw firebaseError(
            "auth/requires-recent-login",
            "This operation is sensitive and requires recent authentication.",
          );
        }
        return undefined;
      },
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: requires-recent-login enters the re-authentication state",
      flow.getState().status === "requiresReauthentication",
    );
    await flow.reauthenticateAndResume("wrong-password");
    check(
      "deletion: a failed re-authentication stays in the re-auth state with an error",
      flow.getState().status === "requiresReauthentication" &&
        flow.getState().message !== null &&
        calls.firebase === 1,
    );
    recentLogin = false;
    await flow.reauthenticateAndResume("correct-password");
    check(
      "deletion: successful re-authentication resumes and completes deletion",
      flow.getState().status === "complete" && calls.firebase === 2,
    );
  }

  // ----- deletion: recent-login demanded again after reauth = terminal -----
  {
    const { deps, calls } = makeDeletionDeps({
      deleteFirebaseUser: async () => {
        throw firebaseError("auth/requires-recent-login");
      },
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    await flow.reauthenticateAndResume("correct-password");
    check(
      "deletion: a second recent-login demand after re-auth is terminal, not a loop",
      flow.getState().status === "failed" && calls.firebase === 2,
      `state=${flow.getState().status} firebase=${calls.firebase}`,
    );
    await flow.retry();
    check(
      "deletion: retry in the terminal state does nothing further",
      flow.getState().status === "failed" && calls.firebase === 2,
    );
  }

  // ----- deletion: no password provider = terminal guidance -----
  {
    const { deps, calls } = makeDeletionDeps({
      hasPasswordProvider: false,
      deleteFirebaseUser: async () => {
        throw firebaseError("auth/requires-recent-login");
      },
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion: recent-login without a password credential is terminal with guidance",
      flow.getState().status === "failed" && calls.reauth === 0,
    );
  }

  // ----- deletion race: sign-out BEFORE the backend request -----
  {
    const { deps, calls } = makeDeletionDeps({ initialUid: null });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion race: sign-out before the backend request aborts the flow",
      flow.getState().status === "abortedSessionChanged" &&
        flow.getState().backendDeleted === false,
    );
    check(
      "deletion race: no destructive call runs after a pre-start sign-out",
      calls.backend === 0 && calls.firebase === 0,
    );
  }

  // ----- deletion race: account switch BEFORE the backend request -----
  {
    const { deps, calls, backendArgs } = makeDeletionDeps({
      initialUid: "uid-b",
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion race: an account switch before the backend request aborts the flow",
      flow.getState().status === "abortedSessionChanged" &&
        calls.backend === 0 &&
        calls.firebase === 0,
    );
    check(
      "deletion race: the other account's backend row is never targeted",
      backendArgs.length === 0,
    );
  }

  // ----- deletion race: sign-out WHILE the backend request is pending -----
  {
    let resolveBackend;
    const { deps, calls, auth, backendArgs } = makeDeletionDeps({
      backendImpl: () =>
        new Promise((resolve) => {
          resolveBackend = () => resolve({ uid: "uid-a" });
        }),
    });
    const flow = new AccountDeletionFlow(deps);
    const started = flow.start("uid-a");
    await until(() => calls.backend === 1);
    auth.currentUid = null; // sign out mid-flight
    resolveBackend();
    await started;
    check(
      "deletion race: sign-out while the backend request is pending aborts before the identity step",
      flow.getState().status === "abortedSessionChanged" &&
        flow.getState().backendDeleted === true &&
        calls.firebase === 0,
    );
    check(
      "deletion race: the backend step ran only for the initiating UID",
      JSON.stringify(backendArgs) === JSON.stringify(["uid-a"]),
    );
  }

  // ----- deletion race: account switch WHILE the backend request is pending -----
  {
    let resolveBackend;
    const { deps, calls, auth, firebaseArgs } = makeDeletionDeps({
      backendImpl: () =>
        new Promise((resolve) => {
          resolveBackend = () => resolve({ uid: "uid-a" });
        }),
    });
    const flow = new AccountDeletionFlow(deps);
    const started = flow.start("uid-a");
    await until(() => calls.backend === 1);
    auth.currentUid = "uid-b"; // a different account signs in mid-flight
    resolveBackend();
    await started;
    check(
      "deletion race: account switch while the backend request is pending aborts before the identity step",
      flow.getState().status === "abortedSessionChanged" &&
        flow.getState().backendDeleted === true &&
        calls.firebase === 0,
    );
    check(
      "deletion race: the other account's identity is never targeted",
      firebaseArgs.length === 0,
    );
  }

  // ----- deletion race: session change AFTER backend success, BEFORE identity -----
  {
    const fixture = makeDeletionDeps({
      onStageWrite: () => {
        // The session flips while the stage marker is being saved,
        // i.e. after the backend step, before the identity step.
        fixture.auth.currentUid = null;
      },
    });
    const flow = new AccountDeletionFlow(fixture.deps);
    await flow.start("uid-a");
    check(
      "deletion race: a session change after backend success stops the identity step",
      flow.getState().status === "abortedSessionChanged" &&
        flow.getState().backendDeleted === true &&
        flow.getState().stagePersisted === true &&
        fixture.calls.firebase === 0,
    );
    check(
      "deletion race: the persisted stage survives for a later resume",
      fixture.store.value === "uid-a",
    );
    // Recovery: the original user signs back in; a fresh flow resumes
    // from the persisted stage and finishes without a backend call.
    fixture.auth.currentUid = "uid-a";
    const resumed = new AccountDeletionFlow(fixture.deps);
    await resumed.start("uid-a");
    check(
      "deletion race: signing back in resumes at the identity step and completes",
      resumed.getState().status === "complete" &&
        fixture.calls.backend === 1 &&
        fixture.calls.firebase === 1,
    );
  }

  // ----- deletion race: wiring-level session-changed error mid-flow -----
  {
    const { deps, calls } = makeDeletionDeps({
      backendImpl: async () => {
        throw firebaseError("auth/session-changed");
      },
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion race: a session-changed error from a dependency aborts safely",
      flow.getState().status === "abortedSessionChanged" &&
        flow.getState().backendDeleted === false &&
        calls.firebase === 0,
    );
  }

  // ----- deletion: stage-write failure, identity completes in-process -----
  {
    const { deps, calls } = makeDeletionDeps({
      stageWriteError: new Error("storage unavailable"),
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion persistence: a failed stage write is an explicit state, not swallowed",
      flow.getState().status === "stagePersistenceFailed" &&
        calls.backend === 1 &&
        calls.firebase === 0,
    );
    await flow.retry();
    check(
      "deletion persistence: continuing in-process completes without re-running the backend step",
      flow.getState().status === "complete" &&
        calls.backend === 1 &&
        calls.firebase === 1,
      `backend=${calls.backend} firebase=${calls.firebase}`,
    );
  }

  // ----- deletion: stage-write failure + identity failure, honest combined state -----
  {
    let failOnce = true;
    const { deps, calls } = makeDeletionDeps({
      stageWriteError: new Error("storage unavailable"),
      deleteFirebaseUser: async () => {
        if (failOnce) {
          failOnce = false;
          throw new Error("network error during identity deletion");
        }
        return undefined;
      },
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    await flow.retry(); // continue past the stage warning; identity fails
    check(
      "deletion persistence: stage-write failure plus identity failure reports both facts",
      flow.getState().status === "partialFailure" &&
        flow.getState().stagePersisted === false,
    );
    await flow.start("uid-a"); // an explicit re-start, not retry()
    check(
      "deletion persistence: re-starting in the same process never re-runs the backend step",
      flow.getState().status === "complete" &&
        calls.backend === 1 &&
        calls.firebase === 2,
      `backend=${calls.backend} firebase=${calls.firebase}`,
    );
  }

  // ----- deletion: restart with NO persisted marker (the ambiguous 401) -----
  {
    const { deps, calls } = makeDeletionDeps({
      backendError: apiAuthError(),
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a");
    check(
      "deletion persistence: restart without a marker surfaces the ambiguous state",
      flow.getState().status === "backendAmbiguous" && calls.firebase === 0,
    );
    await flow.retry();
    check(
      "deletion persistence: the ambiguous state is not blindly retried and the identity is never deleted on it",
      flow.getState().status === "backendAmbiguous" &&
        calls.backend === 1 &&
        calls.firebase === 0,
    );
  }

  // ----- deletion single-flight: concurrent start during the stage read -----
  {
    const read = deferred();
    let reads = 0;
    const { deps, calls } = makeDeletionDeps({
      stageReadImpl: () => {
        reads += 1;
        return read.promise;
      },
    });
    const flow = new AccountDeletionFlow(deps);
    const first = flow.start("uid-a");
    const second = flow.start("uid-a");
    const third = flow.start("uid-a");
    check(
      "deletion single-flight: overlapping starts during the stage read issue no second read",
      reads === 1,
      `reads=${reads}`,
    );
    read.resolve(null); // no persisted stage: the one run does the full flow
    await Promise.all([first, second, third]);
    check(
      "deletion single-flight: exactly one backend deletion across concurrent starts",
      calls.backend === 1 && calls.firebase === 1,
      `backend=${calls.backend} firebase=${calls.firebase}`,
    );
    check(
      "deletion single-flight: the in-flight run's outcome is the final state",
      flow.getState().status === "complete",
    );
  }

  // ----- deletion single-flight: concurrent start on the resume path -----
  {
    const read = deferred();
    let reads = 0;
    const { deps, calls } = makeDeletionDeps({
      stageReadImpl: () => {
        reads += 1;
        return read.promise;
      },
    });
    const flow = new AccountDeletionFlow(deps);
    const first = flow.start("uid-a");
    const second = flow.start("uid-a");
    read.resolve("uid-a"); // the backend step already completed previously
    await Promise.all([first, second]);
    check(
      "deletion single-flight: concurrent starts on the resume path never call the backend",
      calls.backend === 0 && reads === 1,
      `backend=${calls.backend} reads=${reads}`,
    );
    check(
      "deletion single-flight: the identity step runs exactly once on the resume path",
      calls.firebase === 1 && flow.getState().status === "complete",
      `firebase=${calls.firebase} state=${flow.getState().status}`,
    );
  }

  // ----- deletion single-flight: overlapping re-auth continuations -----
  {
    const reauth = deferred();
    const { deps, calls } = makeDeletionDeps({
      deleteFirebaseUser: async (n) => {
        if (n === 1) throw firebaseError("auth/requires-recent-login");
        return undefined;
      },
      reauthImpl: () => reauth.promise,
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a"); // lands in requiresReauthentication
    const first = flow.reauthenticateAndResume("correct-password");
    const second = flow.reauthenticateAndResume("correct-password");
    reauth.resolve(undefined);
    await Promise.all([first, second]);
    check(
      "deletion single-flight: overlapping re-auth continuations re-authenticate once",
      calls.reauth === 1,
      `reauth=${calls.reauth}`,
    );
    check(
      "deletion single-flight: overlapping re-auth continuations delete the identity once",
      calls.firebase === 2 && flow.getState().status === "complete",
      `firebase=${calls.firebase} state=${flow.getState().status}`,
    );
  }

  // ----- deletion single-flight: overlapping retries at the identity step -----
  {
    const identity = deferred();
    const { deps, calls } = makeDeletionDeps({
      stageWriteError: new Error("storage unavailable"),
      deleteFirebaseUser: () => identity.promise,
    });
    const flow = new AccountDeletionFlow(deps);
    await flow.start("uid-a"); // stagePersistenceFailed; backend already done
    const first = flow.retry();
    const second = flow.retry();
    identity.resolve(undefined);
    await Promise.all([first, second]);
    check(
      "deletion single-flight: overlapping retries issue exactly one identity deletion",
      calls.firebase === 1 &&
        calls.backend === 1 &&
        flow.getState().status === "complete",
      `backend=${calls.backend} firebase=${calls.firebase} state=${flow.getState().status}`,
    );
  }

  // ----- profile loader: missing (404) is its own state (P0.9) -----
  {
    let behavior = "missing";
    const loader = new ProfileLoader(async () => {
      if (behavior === "missing") throw new ProfileNotFoundError();
      return PROFILE;
    });
    loader.loadFor("uid-a");
    await until(() => loader.getState().status === "missing");
    check(
      "profile: a 404 read lands in the missing state, not error",
      loader.getState().status === "missing",
    );
    behavior = "found";
    loader.retry();
    await until(() => loader.getState().status === "loaded");
    check(
      "profile: retry from missing observes the provisioned row",
      loader.getState().status === "loaded",
    );
  }

  // ----- provider sign-in: Google exchange (P0.9) -----
  {
    const { deps, calls, seen } = makeProviderDeps();
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: Google credential exchanges with Firebase and signs in",
      outcome.status === "signedIn" &&
        outcome.uid === "uid-google" &&
        outcome.profileStatus === "existing" &&
        calls.googleExchange === 1 &&
        seen.googleIdToken === "google-id-token",
      JSON.stringify(outcome),
    );
    check(
      "providers: existing profile leaves no pending provisioning",
      flow.getPendingProvisioning() === null,
    );
  }
  {
    const { deps } = makeProviderDeps({ profileStatus: "missing" });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: first Google sign-in with no profile reports missing",
      outcome.status === "signedIn" && outcome.profileStatus === "missing",
    );
    const pending = flow.getPendingProvisioning();
    check(
      "providers: pending provisioning captures the provider email and name",
      pending !== null &&
        pending.uid === "uid-google" &&
        pending.email === "user@example.com" &&
        pending.displayName === "Test User",
      JSON.stringify(pending),
    );
  }
  {
    const { deps, calls } = makeProviderDeps({
      googleError: codedError("provider/cancelled"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: Google cancellation is a silent cancelled outcome (no Firebase call)",
      outcome.status === "cancelled" && calls.googleExchange === 0,
    );
  }
  {
    const { deps, calls } = makeProviderDeps({
      googleError: codedError("provider/missing-credential"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: a Google sign-in with no ID token is a safe error, never exchanged",
      outcome.status === "error" &&
        calls.googleExchange === 0 &&
        !outcome.message.includes("provider/"),
      JSON.stringify(outcome),
    );
  }
  {
    const { deps, calls } = makeProviderDeps({ googleConfigured: false });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: an unconfigured Google build reports unavailable without calling the SDK",
      outcome.status === "unavailable" && calls.googleSignIn === 0,
    );
  }
  {
    const { deps } = makeProviderDeps({
      googleExchangeError: codedError("auth/network-request-failed"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: a network failure during exchange is a safe, retryable error",
      outcome.status === "error" && outcome.message.includes("network"),
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProviderDeps({
      checkProfileError: new Error("backend down"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "providers: a profile-check outage never gates the identity (status unknown)",
      outcome.status === "signedIn" && outcome.profileStatus === "unknown",
    );
  }
  {
    // Single-flight: a second tap while the provider sheet is open
    // is turned away and the first run's outcome stands.
    const gate = deferred();
    const { deps, calls } = makeProviderDeps({
      googleImpl: () => gate.promise,
    });
    const flow = new ProviderSignInFlow(deps);
    const first = flow.signInWithGoogle();
    const second = await flow.signInWithGoogle();
    gate.resolve({
      idToken: "google-id-token",
      email: "user@example.com",
      displayName: "Test User",
    });
    const firstOutcome = await first;
    check(
      "providers: overlapping sign-in calls run the provider flow exactly once",
      second.status === "error" &&
        firstOutcome.status === "signedIn" &&
        calls.googleSignIn === 1 &&
        calls.googleExchange === 1,
      `second=${second.status} first=${firstOutcome.status} signIn=${calls.googleSignIn}`,
    );
  }

  // ----- provider sign-in: Apple exchange + nonce (P0.9) -----
  {
    const { deps, calls, seen } = makeProviderDeps({
      profileStatus: "missing",
      appleImpl: async () => ({
        identityToken: "apple-identity-token",
        email: "first@example.com",
        fullName: "First Consent",
      }),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithApple();
    check(
      "providers: Apple receives the hashed nonce and Firebase the raw nonce",
      outcome.status === "signedIn" &&
        seen.appleHashedNonce === "hashed-nonce-value" &&
        seen.appleRawNonce === "raw-nonce-value" &&
        seen.appleIdentityToken === "apple-identity-token",
      JSON.stringify(seen),
    );
    const pending = flow.getPendingProvisioning();
    check(
      "providers: Apple first-consent name and email are captured for provisioning",
      pending !== null &&
        pending.email === "user@privaterelay.appleid.com" &&
        pending.displayName === "First Consent",
      JSON.stringify(pending),
    );
    check(
      "providers: the nonce pair is generated exactly once per Apple sign-in",
      calls.nonce === 1 && calls.appleSignIn === 1,
    );
  }
  {
    const { deps, calls } = makeProviderDeps({ appleAvailable: false });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithApple();
    check(
      "providers: Apple unavailable on this device never starts the flow",
      outcome.status === "unavailable" &&
        calls.appleSignIn === 0 &&
        calls.nonce === 0,
    );
  }
  {
    const { deps, calls } = makeProviderDeps({
      appleError: codedError("provider/cancelled"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithApple();
    check(
      "providers: Apple cancellation is a silent cancelled outcome (no Firebase call)",
      outcome.status === "cancelled" && calls.appleExchange === 0,
    );
  }
  {
    const { deps } = makeProviderDeps({
      appleError: codedError("provider/failed"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithApple();
    check(
      "providers: an Apple provider failure surfaces safe copy only",
      outcome.status === "error" && !outcome.message.includes("provider/"),
      JSON.stringify(outcome),
    );
  }

  // ----- account linking and duplicate recovery (P0.9) -----
  {
    const { deps, calls, state } = makeProviderDeps({
      googleExchangeError: codedError(
        "auth/account-exists-with-different-credential",
        { email: "user@example.com" },
      ),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "linking: account-exists lands in the explicit linkingRequired state",
      outcome.status === "linkingRequired" &&
        outcome.email === "user@example.com" &&
        outcome.existingMethods.join(",") === "password" &&
        outcome.message.includes("already has a Beer Passport account"),
      JSON.stringify(outcome),
    );
    check(
      "linking: no identity was created and a pending link is held",
      flow.getPendingLink() !== null && calls.link === 0,
    );
    // The user signs in with the existing method (email/password):
    state.currentUid = "uid-existing";
    const linkOutcome = await flow.completePendingLink();
    check(
      "linking: after existing-method sign-in the credential links to the same UID",
      linkOutcome.status === "linked" &&
        linkOutcome.uid === "uid-existing" &&
        calls.link === 1 &&
        flow.getPendingLink() === null,
      JSON.stringify(linkOutcome),
    );
  }
  {
    const { deps } = makeProviderDeps();
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.completePendingLink();
    check(
      "linking: completing with nothing pending is a no-op outcome",
      outcome.status === "noPendingLink",
    );
  }
  {
    const { deps, calls } = makeProviderDeps({
      googleExchangeError: codedError(
        "auth/account-exists-with-different-credential",
        { email: "user@example.com" },
      ),
    });
    const flow = new ProviderSignInFlow(deps);
    await flow.signInWithGoogle();
    const outcome = await flow.completePendingLink();
    check(
      "linking: a link attempted while signed out waits, and the pending link is kept",
      outcome.status === "notSignedIn" &&
        calls.link === 0 &&
        flow.getPendingLink() !== null,
    );
  }
  {
    const { deps, state } = makeProviderDeps({
      googleExchangeError: codedError(
        "auth/account-exists-with-different-credential",
        { email: "user@example.com" },
      ),
      linkError: codedError("auth/credential-already-in-use"),
    });
    const flow = new ProviderSignInFlow(deps);
    await flow.signInWithGoogle();
    state.currentUid = "uid-existing";
    const outcome = await flow.completePendingLink();
    check(
      "linking: credential-already-in-use resolves the pending link with an explanation",
      outcome.status === "alreadyResolved" && flow.getPendingLink() === null,
      JSON.stringify(outcome),
    );
  }
  {
    const { deps, state } = makeProviderDeps({
      appleExchangeError: codedError(
        "auth/account-exists-with-different-credential",
        { email: "user@example.com" },
      ),
      linkError: codedError("auth/provider-already-linked"),
    });
    const flow = new ProviderSignInFlow(deps);
    await flow.signInWithApple();
    state.currentUid = "uid-existing";
    const outcome = await flow.completePendingLink();
    check(
      "linking: provider-already-linked resolves as already linked to this account",
      outcome.status === "alreadyResolved" && flow.getPendingLink() === null,
      JSON.stringify(outcome),
    );
  }
  {
    const { deps, state } = makeProviderDeps({
      googleExchangeError: codedError(
        "auth/account-exists-with-different-credential",
        { email: "user@example.com" },
      ),
      linkError: codedError("auth/requires-recent-login"),
    });
    const flow = new ProviderSignInFlow(deps);
    await flow.signInWithGoogle();
    state.currentUid = "uid-existing";
    const outcome = await flow.completePendingLink();
    check(
      "linking: requires-recent-login keeps the pending link for a fresh-sign-in retry",
      outcome.status === "error" && flow.getPendingLink() !== null,
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProviderDeps({
      googleExchangeError: codedError("auth/invalid-credential"),
    });
    const flow = new ProviderSignInFlow(deps);
    const outcome = await flow.signInWithGoogle();
    check(
      "linking: an unverifiable credential is a safe error, not a linking prompt",
      outcome.status === "error" && flow.getPendingLink() === null,
      JSON.stringify(outcome),
    );
  }

  // ----- provider sign-out (P0.9) -----
  {
    const { deps, calls } = makeProviderDeps({
      googleSignOutError: new Error("google sdk gone"),
    });
    const flow = new ProviderSignInFlow(deps);
    flow.setPendingProvisioning({
      uid: "uid-google",
      email: "user@example.com",
      displayName: null,
    });
    await flow.signOut();
    check(
      "providers: sign-out clears the Firebase session even when Google sign-out fails",
      calls.googleSignOut === 1 && calls.firebaseSignOut === 1,
    );
    check(
      "providers: sign-out drops pending provisioning context",
      flow.getPendingProvisioning() === null,
    );
  }

  // ----- profile provisioning (P0.9) -----
  {
    const { deps, calls } = makeProvisionDeps();
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: a clean create provisions the profile in one call",
      outcome.status === "created" && calls.create === 1 && calls.load === 0,
    );
  }
  {
    const { deps, calls } = makeProvisionDeps({
      createError: apiErrorShape("validation", 400, "User already exists"),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: a repeat POST answered 'User already exists' verifies as the same user's row",
      outcome.status === "alreadyExisted" &&
        calls.create === 1 &&
        calls.load === 1,
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProvisionDeps({
      createError: apiErrorShape("validation", 400, "User already exists"),
      loadError: apiErrorShape("notFound", 404, "User not found"),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: 'User already exists' with no row for this UID is a conflict, not a success",
      outcome.status === "conflict",
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProvisionDeps({
      createError: apiErrorShape("validation", 400, "User already exists"),
      loadImpl: async () => ({
        id: 9,
        uid: "uid-someone-else",
        user_name: "mallory",
        private: false,
      }),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: an existing row for a different UID is a conflict",
      outcome.status === "conflict",
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProvisionDeps({
      createError: apiErrorShape("validation", 400, "User already exists"),
      loadError: apiErrorShape("network", undefined, undefined),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: an unverifiable duplicate state is a retryable failure",
      outcome.status === "failed",
      JSON.stringify(outcome),
    );
  }
  {
    const { deps, calls } = makeProvisionDeps({
      createError: apiErrorShape("validation", 400, "Inavlid username!"),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: the server's username rejection maps to safe copy (server text never shown)",
      outcome.status === "rejected" &&
        outcome.message.includes("not allowed") &&
        !outcome.message.includes("Inavlid") &&
        calls.load === 0,
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProvisionDeps({
      // Same words, different case: NOT the server's exact duplicate
      // answer, so it must not take the verification path.
      createError: apiErrorShape("validation", 400, "user already exists"),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: only the server's exact duplicate answer triggers verification",
      outcome.status === "rejected",
      JSON.stringify(outcome),
    );
  }
  {
    const { deps, calls } = makeProvisionDeps({
      createError: apiErrorShape("network", undefined, undefined),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: a network failure is retryable and never reads or deletes anything",
      outcome.status === "failed" && calls.load === 0,
      JSON.stringify(outcome),
    );
  }
  {
    const { deps } = makeProvisionDeps({
      createError: apiErrorShape("server", 500, "Something went wrong"),
    });
    const outcome = await provisionProfile(deps, PROVISION_INPUT);
    check(
      "provisioning: a server error is a retryable failure outcome",
      outcome.status === "failed",
      JSON.stringify(outcome),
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
  console.error(`\n${failures} auth scenario(s) failed (${passes} passed).`);
  process.exit(1);
}
console.log(`\nAll ${passes} auth scenarios passed.`);
