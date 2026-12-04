#!/usr/bin/env node
/**
 * Deep-link pipeline scenario tests (P0.5).
 *
 * The pipeline core (deepLinks/routes.ts, deepLinks/parse.ts,
 * deepLinks/coordinator.ts) is dependency-injected and free of React
 * Native imports by design, so it compiles standalone with the
 * project's TypeScript compiler and runs headlessly: parsing and
 * validation, canonical/alias equivalence, dedupe, signed-out and
 * version-gate holding/resume, and rejection outcomes are all pinned
 * here against fake sinks and a fake clock. The association
 * configuration scenarios run the real `expo config` resolution and
 * assert the iOS associated domains, the Android App Links intent
 * filter, and that the app identity did not move.
 *
 * Run: npm run test:links
 */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(repoRoot, ".tmp-links-test");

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
      "deepLinks/routes.ts",
      "deepLinks/parse.ts",
      "deepLinks/coordinator.ts",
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

function makeCoordinator() {
  let now = 1_000_000;
  const navigations = [];
  const rejections = [];
  const coordinator = new DeepLinkCoordinator({
    now: () => now,
    dedupeWindowMs: 10_000,
  });
  coordinator.attachSinks({
    navigate: (destination) => navigations.push(destination),
    onRejected: (outcome) => rejections.push(outcome),
  });
  return {
    coordinator,
    navigations,
    rejections,
    advance: (ms) => {
      now += ms;
    },
    allowAll: () => {
      coordinator.setGateAccess("allowed");
      coordinator.setSessionAccess("signedIn");
      coordinator.setNavigationReady(true);
    },
  };
}

let DeepLinkCoordinator;
let parseDeepLink;
let canonicalUrlFor;

async function main() {
  compileModules();
  ({ DeepLinkCoordinator } = await import(
    join(outDir, "deepLinks/coordinator.js")
  ));
  ({ parseDeepLink } = await import(join(outDir, "deepLinks/parse.js")));
  ({ canonicalUrlFor } = await import(join(outDir, "deepLinks/routes.js")));

  // ---------- parsing: canonical and legacy alias equivalence ----------
  {
    const forms = [
      "https://web.beer-passport.com/beers/3784",
      "beerpassport://beers/3784",
      "https://web.beer-passport.com/beers?id=3784",
      "https://web.beer-passport.com/beer?id=3784",
      "beerpassport://beer?id=3784",
      "beerpassport:///beer?id=3784",
      "https://web.beer-passport.com/beers/3784?id=3784",
      "https://web.beer-passport.com/beers/3784/",
      "beerpassport://beers/3784?utm_source=share",
    ];
    const results = forms.map((u) => parseDeepLink(u));
    check(
      "every known beer link form parses to the same canonical destination",
      results.every(
        (r) =>
          r.ok &&
          r.destination.screen === "Beer" &&
          r.destination.params.beer_id === 3784 &&
          r.destination.key === "Beer:3784",
      ),
      JSON.stringify(results),
    );
    check(
      "canonical URL for a beer destination is the https path form",
      results[0].ok &&
        canonicalUrlFor(results[0].destination) ===
          "https://web.beer-passport.com/beers/3784",
    );
  }

  // ---------- parsing: every ID route, canonical + alias ----------
  {
    const cases = [
      [
        "https://web.beer-passport.com/collections/12",
        "Collection",
        "collection_id",
        12,
      ],
      ["beerpassport://collection?id=12", "Collection", "collection_id", 12],
      ["https://web.beer-passport.com/breweries/7", "Brewery", "brewery_id", 7],
      ["beerpassport://brewery?id=7", "Brewery", "brewery_id", 7],
      ["https://web.beer-passport.com/categories/3", "Category", "cat_id", 3],
      ["beerpassport://category?id=3", "Category", "cat_id", 3],
      [
        "https://web.beer-passport.com/users/42",
        "FriendProfile",
        "friend_id",
        42,
      ],
      ["beerpassport://user?id=42", "FriendProfile", "friend_id", 42],
    ];
    const bad = cases.filter(([url, screen, param, id]) => {
      const r = parseDeepLink(url);
      return !(
        r.ok &&
        r.destination.screen === screen &&
        r.destination.params[param] === id
      );
    });
    check(
      "collection, brewery, category, and user routes parse canonically and via aliases",
      bad.length === 0,
      JSON.stringify(bad),
    );
  }

  // ---------- parsing: home and normalization ----------
  {
    const root = parseDeepLink("https://web.beer-passport.com/");
    const schemeRoot = parseDeepLink("beerpassport://");
    check(
      "bare domain and bare scheme links resolve to the default destination",
      root.ok &&
        root.destination.screen === "BottomTabNavigator" &&
        schemeRoot.ok &&
        schemeRoot.destination.screen === "BottomTabNavigator",
    );
    const zeros = parseDeepLink("https://web.beer-passport.com/beers/007");
    check(
      "leading zeros in an ID are normalized",
      zeros.ok && zeros.destination.params.beer_id === 7,
    );
    const max = parseDeepLink("https://web.beer-passport.com/beers/2147483647");
    check(
      "the largest 32-bit ID is accepted",
      max.ok && max.destination.params.beer_id === 2147483647,
    );
  }

  // ---------- parsing: rejections ----------
  {
    const cases = [
      ["https://web.beer-passport.com/beers/abc", "invalid-id"],
      ["https://web.beer-passport.com/beers/0", "invalid-id"],
      ["https://web.beer-passport.com/beers/-1", "invalid-id"],
      ["https://web.beer-passport.com/beers/1.5", "invalid-id"],
      ["https://web.beer-passport.com/beers/1e3", "invalid-id"],
      ["https://web.beer-passport.com/beers/2147483648", "invalid-id"],
      ["https://web.beer-passport.com/beers/99999999999", "invalid-id"],
      ["https://web.beer-passport.com/beers?id=", "invalid-id"],
      ["https://web.beer-passport.com/beers/1?id=2", "invalid-id"],
      ["https://web.beer-passport.com/beers?id=1&id=2", "invalid-id"],
      ["https://web.beer-passport.com/beers", "missing-id"],
      ["https://web.beer-passport.com/beers/", "missing-id"],
      ["https://web.beer-passport.com/wines/1", "unknown-route"],
      ["https://web.beer-passport.com/beers/1/extra", "unknown-route"],
      ["https://web.beer-passport.com/BEERS/1", "unknown-route"],
      ["https://web.beer-passport.com/?id=5", "unknown-route"],
      ["http://web.beer-passport.com/beers/1", "unsupported-scheme"],
      ["ftp://web.beer-passport.com/beers/1", "unsupported-scheme"],
      ["javascript:alert(1)", "malformed-url"],
      ["web.beer-passport.com/beers/1", "malformed-url"],
      ["https://evil.example.com/beers/1", "unsupported-host"],
      [
        "https://web.beer-passport.com.evil.example.com/beers/1",
        "unsupported-host",
      ],
      ["https://user@web.beer-passport.com/beers/1", "unsupported-host"],
      ["https://web.beer-passport.com:8443/beers/1", "unsupported-host"],
      ["https://web.beer-passport.com/beers/%2e%2e", "unsafe-payload"],
      ["https://web.beer-passport.com/beers/%2F", "unsafe-payload"],
      ["https://web.beer-passport.com/beers/%zz", "unsafe-payload"],
      ["https://web.beer-passport.com/beers/../beers", "unsafe-payload"],
      ["beerpassport://beers\\1", "unsafe-payload"],
      ["", "empty"],
      ["   ", "empty"],
    ];
    const bad = cases.filter(([url, reason]) => {
      const r = parseDeepLink(url);
      return r.ok || r.rejection.reason !== reason;
    });
    check(
      "malformed, unsupported, and unsafe links are rejected with the right reasons",
      bad.length === 0,
      JSON.stringify(bad),
    );
  }

  // ---------- delivery: cold and warm are identical, duplicates deduped ----------
  {
    const h = makeCoordinator();
    h.allowAll();
    h.coordinator.handleUrl("https://web.beer-passport.com/beers/9", "initial");
    check(
      "cold-start link navigates once access is allowed",
      h.navigations.length === 1 && h.navigations[0].key === "Beer:9",
    );
    h.coordinator.handleUrl("https://web.beer-passport.com/beers/9", "event");
    h.coordinator.handleUrl("beerpassport://beer?id=9", "event");
    check(
      "the same destination via listener and via legacy alias does not navigate twice",
      h.navigations.length === 1,
      JSON.stringify(h.navigations),
    );
    h.advance(10_001);
    h.coordinator.handleUrl("https://web.beer-passport.com/beers/9", "event");
    check(
      "the same link tapped again after the dedupe window navigates again",
      h.navigations.length === 2,
    );
    h.coordinator.handleUrl(null, "initial");
    check(
      "a null initial URL is a no-op",
      h.navigations.length === 2 && h.rejections.length === 0,
    );
  }

  // ---------- delivery: warm link while fully allowed ----------
  {
    const h = makeCoordinator();
    h.allowAll();
    h.coordinator.handleUrl("beerpassport://collections/5", "event");
    check(
      "warm link navigates immediately when access is complete",
      h.navigations.length === 1 &&
        h.navigations[0].screen === "Collection" &&
        h.coordinator.getPendingDestination() === null,
    );
  }

  // ---------- holding: navigation not ready yet (cold start race) ----------
  {
    const h = makeCoordinator();
    h.coordinator.setGateAccess("allowed");
    h.coordinator.setSessionAccess("signedIn");
    h.coordinator.handleUrl(
      "https://web.beer-passport.com/beers/11",
      "initial",
    );
    check(
      "a link that beats the navigation mount is held, not dropped",
      h.navigations.length === 0 &&
        h.coordinator.getPendingDestination()?.key === "Beer:11",
    );
    h.coordinator.setNavigationReady(true);
    check(
      "the held link resumes exactly once when navigation is ready",
      h.navigations.length === 1 &&
        h.coordinator.getPendingDestination() === null,
    );
  }

  // ---------- holding: signed out, resume after sign-in ----------
  {
    const h = makeCoordinator();
    h.coordinator.setGateAccess("allowed");
    h.coordinator.setNavigationReady(true);
    h.coordinator.setSessionAccess("signedOut");
    h.coordinator.handleUrl(
      "https://web.beer-passport.com/beers?id=21",
      "event",
    );
    check(
      "a valid link received signed-out is held and does not navigate",
      h.navigations.length === 0 &&
        h.coordinator.getPendingDestination()?.key === "Beer:21",
    );
    h.coordinator.handleUrl(
      "https://web.beer-passport.com/beers?id=21",
      "event",
    );
    h.coordinator.setSessionAccess("signedIn");
    check(
      "the held link resumes exactly once after sign-in (duplicate delivery included)",
      h.navigations.length === 1 && h.navigations[0].key === "Beer:21",
    );
    h.coordinator.setSessionAccess("signedOut");
    h.coordinator.setSessionAccess("signedIn");
    check(
      "a later sign-in does not re-resume a consumed link",
      h.navigations.length === 1,
    );
  }

  // ---------- holding: session still initializing ----------
  {
    const h = makeCoordinator();
    h.coordinator.setGateAccess("allowed");
    h.coordinator.setNavigationReady(true);
    h.coordinator.handleUrl("beerpassport://users/8", "initial");
    check(
      "a link received while the session initializes is held",
      h.navigations.length === 0 &&
        h.coordinator.getPendingDestination()?.key === "FriendProfile:8",
    );
    h.coordinator.setSessionAccess("signedIn");
    check(
      "the initializing-held link resumes on sign-in",
      h.navigations.length === 1,
    );
  }

  // ---------- holding: version gate ----------
  {
    const h = makeCoordinator();
    h.coordinator.setSessionAccess("signedIn");
    h.coordinator.setNavigationReady(true);
    h.coordinator.setGateAccess("checking");
    h.coordinator.handleUrl(
      "https://web.beer-passport.com/beers/31",
      "initial",
    );
    check(
      "a link received while the gate is checking is held",
      h.navigations.length === 0 &&
        h.coordinator.getPendingDestination()?.key === "Beer:31",
    );
    h.coordinator.setGateAccess("blocked");
    check(
      "the held link still does not navigate once the gate blocks",
      h.navigations.length === 0,
    );
    h.coordinator.setGateAccess("allowed");
    check(
      "the gate-held link resumes exactly once when the gate allows access",
      h.navigations.length === 1 && h.navigations[0].key === "Beer:31",
    );
  }
  {
    // Blocked with the provider unmounted: sinks detach, so even a
    // fully "allowed" report cannot navigate until remount.
    const h = makeCoordinator();
    h.allowAll();
    h.coordinator.detachSinks();
    h.coordinator.handleUrl("https://web.beer-passport.com/beers/32", "event");
    check(
      "with the provider unmounted (gate blocked) a link is held, never navigated",
      h.navigations.length === 0 &&
        h.coordinator.getPendingDestination()?.key === "Beer:32",
    );
    const navigations2 = [];
    h.coordinator.attachSinks({
      navigate: (d) => navigations2.push(d),
      onRejected: () => {},
    });
    h.coordinator.setNavigationReady(true);
    check(
      "the link resumes when the provider remounts after the gate opens",
      navigations2.length === 1 && navigations2[0].key === "Beer:32",
    );
  }

  // ---------- holding: latest valid link wins ----------
  {
    const h = makeCoordinator();
    h.coordinator.setGateAccess("allowed");
    h.coordinator.setNavigationReady(true);
    h.coordinator.setSessionAccess("signedOut");
    h.coordinator.handleUrl("https://web.beer-passport.com/beers/1", "event");
    h.coordinator.handleUrl(
      "https://web.beer-passport.com/collections/2",
      "event",
    );
    h.coordinator.setSessionAccess("signedIn");
    check(
      "when two links arrive signed-out, only the latest resumes",
      h.navigations.length === 1 && h.navigations[0].key === "Collection:2",
    );
  }

  // ---------- rejections through the coordinator ----------
  {
    const h = makeCoordinator();
    h.allowAll();
    h.coordinator.handleUrl("https://web.beer-passport.com/beers/abc", "event");
    check(
      "a malformed link never navigates and is reported with default-route recovery allowed",
      h.navigations.length === 0 &&
        h.rejections.length === 1 &&
        h.rejections[0].rejection.reason === "invalid-id" &&
        h.rejections[0].navigateToDefault === true &&
        h.coordinator.getLastRejection()?.reason === "invalid-id",
    );
    h.coordinator.clearRejection();
    check(
      "dismissing the notice clears the recorded rejection",
      h.coordinator.getLastRejection() === null,
    );
  }
  {
    const h = makeCoordinator();
    h.coordinator.setGateAccess("allowed");
    h.coordinator.setNavigationReady(true);
    h.coordinator.setSessionAccess("signedOut");
    h.coordinator.handleUrl("https://evil.example.com/beers/1", "event");
    check(
      "a bad link received signed-out is reported without a default-route reset",
      h.rejections.length === 1 &&
        h.rejections[0].navigateToDefault === false &&
        h.navigations.length === 0,
    );
  }
  {
    // Rejection while the provider is unmounted (gate blocked) is
    // recorded and delivered on remount, exactly once.
    const h = makeCoordinator();
    h.coordinator.detachSinks();
    h.coordinator.handleUrl("https://web.beer-passport.com/wines/1", "event");
    check(
      "a rejection received with no sink attached is recorded, not lost",
      h.rejections.length === 0 &&
        h.coordinator.getLastRejection()?.reason === "unknown-route",
    );
    const rejections2 = [];
    h.coordinator.attachSinks({
      navigate: () => {},
      onRejected: (o) => rejections2.push(o),
    });
    h.coordinator.setNavigationReady(true);
    h.coordinator.setGateAccess("allowed");
    h.coordinator.setSessionAccess("signedIn");
    check(
      "the recorded rejection is delivered once when the app becomes usable",
      rejections2.length === 1 &&
        rejections2[0].rejection.reason === "unknown-route",
    );
  }

  // ---------- association configuration (real expo config) ----------
  {
    const raw = execFileSync(
      join(repoRoot, "node_modules", ".bin", "expo"),
      ["config", "--json"],
      { cwd: repoRoot, encoding: "utf8", stdio: "pipe" },
    );
    const config = JSON.parse(raw.slice(raw.indexOf("{")));
    check(
      "iOS associated domains include the project domain",
      Array.isArray(config.ios?.associatedDomains) &&
        config.ios.associatedDomains.includes("applinks:web.beer-passport.com"),
      JSON.stringify(config.ios?.associatedDomains),
    );
    const filters = config.android?.intentFilters ?? [];
    const appLinkFilter = filters.find((f) => f.autoVerify === true);
    const prefixes = (appLinkFilter?.data ?? [])
      .filter((d) => d.scheme === "https" && d.host === "web.beer-passport.com")
      .map((d) => d.pathPrefix)
      .sort();
    check(
      "Android declares an autoVerify https App Links filter for the domain and app paths",
      appLinkFilter !== undefined &&
        appLinkFilter.action === "VIEW" &&
        JSON.stringify(prefixes) ===
          JSON.stringify(
            [
              "/beers",
              "/breweries",
              "/categories",
              "/collections",
              "/users",
            ].sort(),
          ),
      JSON.stringify(filters),
    );
    check(
      "app identity is unchanged (bundle ID, package, scheme, EAS project)",
      config.ios?.bundleIdentifier === "com.beerpassport" &&
        config.android?.package === "com.frank_pizz10.beerpassport" &&
        config.scheme === "beerpassport" &&
        config.extra?.eas?.projectId === "451c62c3-bd28-4fc1-8724-1571c640478c",
      JSON.stringify({
        ios: config.ios?.bundleIdentifier,
        android: config.android?.package,
        scheme: config.scheme,
        projectId: config.extra?.eas?.projectId,
      }),
    );
  }

  console.log(`\n${passes} passed, ${failures} failed`);
  if (failures > 0) process.exitCode = 1;
}

try {
  await main();
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
