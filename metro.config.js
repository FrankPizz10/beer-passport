// Metro configuration. Sentry's Expo config wrapper is the documented
// integration for @sentry/react-native on Expo SDK 58: it injects the
// debug ids that let the Sentry build step upload matching source maps
// (upload itself happens only in builds that provide the Sentry build
// secrets; see docs/error-monitoring-and-recovery.md). With no Sentry
// configuration present this behaves as the default Expo Metro config.
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

module.exports = config;
