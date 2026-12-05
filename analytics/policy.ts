/**
 * Analytics enabled policy (P0.11) — when collection may run.
 *
 * Pure: no React Native, Firebase, or config imports, so the node
 * suite (`npm run test:analytics`) exercises it headlessly. The app
 * wiring (`analytics/index.ts`) supplies the inputs from the
 * `__DEV__` bundle flag, the EAS environment, and the kill-switch
 * env var.
 *
 * Priority order:
 * 1. An explicit kill-switch value wins over everything:
 *    `EXPO_PUBLIC_ANALYTICS_ENABLED=false` disables collection in
 *    every build; `"true"` enables it even in a development build
 *    (the DebugView override for validating events on a rebuilt
 *    dev client).
 * 2. Otherwise collection follows the build: ON outside
 *    development, OFF inside it. Development means EITHER the
 *    `__DEV__` bundle flag OR the `development` EAS environment, so
 *    a release build of the development profile is still off.
 */
export interface AnalyticsEnabledInput {
  /** The `__DEV__` bundle flag (true in dev-client / Metro bundles). */
  isDev: boolean;
  /** Whether the build belongs to the `development` EAS environment. */
  isDevelopmentEnv: boolean;
  /** The explicit `EXPO_PUBLIC_ANALYTICS_ENABLED` flag, when set. */
  envFlag?: boolean;
}

export function resolveAnalyticsEnabled(input: AnalyticsEnabledInput): boolean {
  if (input.envFlag === false) return false;
  if (input.envFlag === true) return true;
  return !(input.isDev || input.isDevelopmentEnv);
}
