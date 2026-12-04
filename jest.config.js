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
  testMatch: ["**/__tests__/**/*.test.{ts,tsx}"],
};
