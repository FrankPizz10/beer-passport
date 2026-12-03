import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Dynamic Expo config. The static base lives in `app.json` (identity,
 * plugins, splash, updates) and is passed in as `config`; this function
 * only adjusts environment-dependent, non-identity values:
 *
 * - The display name gets an environment suffix in development and preview
 *   so those builds are distinguishable on a device. The production name is
 *   exactly "Beer Passport".
 * - `extra.appEnv` records which environment the build belongs to, for
 *   tooling and support. Runtime code reads the same value from
 *   `EXPO_PUBLIC_APP_ENV` through Constants/env.ts.
 *
 * Application identifiers NEVER vary by environment: the iOS
 * bundleIdentifier (com.beerpassport), the Android package
 * (com.frank_pizz10.beerpassport), the scheme, slug, and EAS project id all
 * come from app.json untouched. Changing them would break the existing App
 * Store / Play identity and the Firebase/EAS project mapping.
 *
 * The environment comes from EXPO_PUBLIC_APP_ENV, set per EAS build profile
 * in eas.json and in `.env` for local development. Anything other than
 * "preview" or "production" is treated as development (fail-safe default,
 * matching Constants/env.ts).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? "development";
  const isProduction = appEnv === "production";
  const baseName = config.name ?? "Beer Passport";

  return {
    ...config,
    name: isProduction ? baseName : `${baseName} (${appEnv})`,
    extra: {
      ...config.extra,
      appEnv,
    },
  } as ExpoConfig;
};
