module.exports = function (api) {
  // Cache keyed on the Babel env: the plugin list below is env-dependent,
  // which api.cache(true) cannot express.
  api.cache.using(
    () => process.env.BABEL_ENV || process.env.NODE_ENV || "development",
  );
  return {
    presets: ["babel-preset-expo"],
    // Test-only (P0.7): under Jest there is no --experimental-vm-modules,
    // so a real dynamic import() throws. The version gate deliberately
    // loads its native Remote Config adapter via dynamic import and
    // treats any load failure as "adapter unavailable" (fail-open) —
    // which would make its blocked/banner states unreachable in tests.
    // dynamic-import-node rewrites import() to a deferred require()
    // under Jest only, so jest.mock can substitute the adapter.
    // Metro/dev/production builds are unaffected (env !== "test").
    plugins: api.env("test") ? ["dynamic-import-node"] : [],
  };
};
