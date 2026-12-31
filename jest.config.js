// Jest configuration (P0.7).
//
// Two test systems live in this repo and must never collide:
//   - scripts/test-*.mjs — plain-node scenario suites, run via the
//     individual `npm run test:<name>` scripts (and by CI discovery).
//   - __tests__/**/*.test.tsx — Jest + React Native Testing Library
//     render tests, run via `npm run test:jest`.
//
// testMatch is scoped to __tests__/ so Jest never picks up the node
// suites, and the node suites never import Jest code. See
// docs/ci-and-testing.md for the full picture.
/** @type {import("jest").Config} */
module.exports = {
  preset: "jest-expo",
  // Expo SDK keeps expo-asset nested under expo with npm’s dependency layout.
  moduleNameMapper: {
    "^expo-asset$": require.resolve("expo-asset", {
      paths: [require.resolve("expo/package.json")],
    }),
  },
  testMatch: ["**/__tests__/**/*.test.{ts,tsx}"],
  // Render tests pay cold transform and first-render costs on CI
  // runners; the 5s Jest default timed out HomeScreen's first test
  // (PR #84) while the same suite passed locally in well under 1s
  // per test. 30s bounds a genuinely hung test without flaking on
  // runner load.
  testTimeout: 30000,
};
