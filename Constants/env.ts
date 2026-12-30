/**
 * Centralized, validated application configuration.
 *
 * This module is the ONLY place in the app that reads `process.env`.
 * Every value comes from an `EXPO_PUBLIC_*` variable. Expo inlines those
 * variables into the JavaScript bundle at build time, so they are PUBLIC:
 * anyone with the compiled app can extract them. Never put a privileged
 * credential (server secret, signing key, service-account key, database
 * password) in an `EXPO_PUBLIC_*` variable. See `.env.example` and
 * `docs/environments-and-builds.md`.
 *
 * Validation runs once, at module load (app startup). A missing or invalid
 * value throws an actionable error naming the variable and the fix, instead
 * of surfacing later as an undefined URL or a silent network failure.
 *
 * Each variable is referenced with static dot notation
 * (`process.env.EXPO_PUBLIC_X`) because Expo only inlines references
 * written exactly that way.
 */
import { z } from "zod";

const appEnvSchema = z.enum(["development", "preview", "production"]);

const envSchema = z.object({
  /**
   * Which environment this build belongs to. Set per EAS build profile in
   * eas.json; set in `.env` for local development. Defaults to
   * "development" (the fail-safe direction: an unconfigured build is a
   * development build, never silently a production one). Production builds
   * always set it explicitly through the production EAS profile.
   */
  appEnv: appEnvSchema.default("development"),
  /** Base URL of the BeerPassport API. Required. */
  apiUrl: z.url({ error: "must be a valid URL, e.g. https://api.example.com" }),
  /**
   * The production API base URL. Guard-only: it is never used to make
   * requests. When set, non-production builds refuse to start if `apiUrl`
   * points at the same origin, so a development or preview build cannot
   * accidentally talk to production services. Set it in the development and
   * preview EAS environments (see docs/environments-and-builds.md).
   */
  productionApiUrl: z.url({ error: "must be a valid URL" }).optional(),
  /** Firebase web configuration (project identifiers, not secrets). */
  firebaseApiKey: z.string().min(1),
  firebaseAuthDomain: z.string().min(1),
  firebaseProjectId: z.string().min(1),
  firebaseStorageBucket: z.string().min(1),
  firebaseMessagingSenderId: z.string().min(1),
  firebaseAppId: z.string().min(1),
  /** Optional: only needed for Firebase Analytics. */
  firebaseMeasurementId: z.string().min(1).optional(),
  /**
   * Firebase Auth emulator URL (e.g. http://localhost:9099). Honored only
   * when appEnv is "development"; setting it in any other environment is a
   * configuration error.
   */
  firebaseEmulatorUrl: z.url({ error: "must be a valid URL" }).optional(),
  /** Expo project id used for push notifications. Required. */
  expoProjectId: z.string().min(1),
  /**
   * Sentry DSN for error monitoring (P0.6). Optional: when unset,
   * monitoring is disabled and the app behaves exactly as it did
   * before P0.6. A DSN is a project identifier with a write-only
   * ingest key, not a privileged credential; it is still only ever
   * supplied through the environment, never committed as a literal.
   */
  sentryDsn: z.url({ error: "must be a valid Sentry DSN URL" }).optional(),
  /**
   * Google Sign-In web OAuth client ID (P0.9). Optional: when unset,
   * Google sign-in is unavailable (its button is disabled) and every
   * other sign-in method is unaffected. A client ID is a public
   * identifier, not a secret — the matching client SECRET is never
   * used by the app and must never be placed in an EXPO_PUBLIC_*
   * variable. The value comes from the Firebase console (the web
   * OAuth client created for the project); see
   * docs/auth-and-account-deletion.md for the provider setup
   * checklist.
   */
  googleWebClientId: z.string().min(1).optional(),
  /**
   * Controlled render-failure trigger for P0.6 acceptance testing.
   * Only the literal "true" enables it, and the guards below refuse
   * it outside development builds.
   */
  crashTest: z.enum(["true", "false"]).optional(),
  /**
   * Firebase Analytics kill-switch / DebugView override (P0.11).
   * Optional: when unset, collection follows the build — on in
   * preview/production, off in development. The literal "false"
   * disables collection in every build; the literal "true" enables
   * it even in a development build (the DebugView override for
   * validating events on a rebuilt dev client). It is a plain
   * on/off flag, never a secret. See docs/analytics.md.
   */
  analyticsEnabled: z.enum(["true", "false"]).optional(),
  simulatorTestAccount: z.enum(["alex", "jamie", "casey", "riley"]).optional(),
  simulatorTestMode: z.enum(["true", "false"]).optional(),
  simulatorLogin: z.enum(["true", "false"]).optional(),
});

type EnvInput = z.infer<typeof envSchema>;

const rawEnv = {
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
  apiUrl: process.env.EXPO_PUBLIC_API_URL,
  productionApiUrl: process.env.EXPO_PUBLIC_PRODUCTION_API_URL,
  firebaseApiKey: process.env.EXPO_PUBLIC_API_KEY,
  firebaseAuthDomain: process.env.EXPO_PUBLIC_AUTH_DOMAIN,
  firebaseProjectId: process.env.EXPO_PUBLIC_PROJECT_ID,
  firebaseStorageBucket: process.env.EXPO_PUBLIC_STORAGE_BUCKET,
  firebaseMessagingSenderId: process.env.EXPO_PUBLIC_MESSAGE_SENDER_ID,
  firebaseAppId: process.env.EXPO_PUBLIC_APP_ID,
  firebaseMeasurementId: process.env.EXPO_PUBLIC_MEASUREMENT_ID,
  firebaseEmulatorUrl: process.env.EXPO_PUBLIC_FIREBASE_EMULATOR,
  expoProjectId: process.env.EXPO_PUBLIC_EXPO_PROJECT_ID,
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  crashTest: process.env.EXPO_PUBLIC_CRASH_TEST,
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  analyticsEnabled: process.env.EXPO_PUBLIC_ANALYTICS_ENABLED,
  simulatorTestAccount: process.env.EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT,
  simulatorTestMode: process.env.EXPO_PUBLIC_SIMULATOR_TEST_MODE,
  simulatorLogin: process.env.EXPO_PUBLIC_SIMULATOR_LOGIN,
};

/** Maps each schema field back to the environment variable that feeds it. */
const variableNames: Record<keyof typeof rawEnv, string> = {
  appEnv: "EXPO_PUBLIC_APP_ENV",
  apiUrl: "EXPO_PUBLIC_API_URL",
  productionApiUrl: "EXPO_PUBLIC_PRODUCTION_API_URL",
  firebaseApiKey: "EXPO_PUBLIC_API_KEY",
  firebaseAuthDomain: "EXPO_PUBLIC_AUTH_DOMAIN",
  firebaseProjectId: "EXPO_PUBLIC_PROJECT_ID",
  firebaseStorageBucket: "EXPO_PUBLIC_STORAGE_BUCKET",
  firebaseMessagingSenderId: "EXPO_PUBLIC_MESSAGE_SENDER_ID",
  firebaseAppId: "EXPO_PUBLIC_APP_ID",
  firebaseMeasurementId: "EXPO_PUBLIC_MEASUREMENT_ID",
  firebaseEmulatorUrl: "EXPO_PUBLIC_FIREBASE_EMULATOR",
  expoProjectId: "EXPO_PUBLIC_EXPO_PROJECT_ID",
  sentryDsn: "EXPO_PUBLIC_SENTRY_DSN",
  crashTest: "EXPO_PUBLIC_CRASH_TEST",
  googleWebClientId: "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID",
  analyticsEnabled: "EXPO_PUBLIC_ANALYTICS_ENABLED",
  simulatorTestAccount: "EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT",
  simulatorTestMode: "EXPO_PUBLIC_SIMULATOR_TEST_MODE",
  simulatorLogin: "EXPO_PUBLIC_SIMULATOR_LOGIN",
};

function urlOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return value;
  }
}

function isLocalHost(value: string): boolean {
  try {
    const host = new URL(value).hostname;
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "10.0.2.2" ||
      host === "::1"
    );
  } catch {
    return false;
  }
}

/**
 * Cross-field safety guards. These run after schema validation and throw
 * the same actionable error format. They are a client-side seatbelt, not a
 * security boundary: they stop accidental misconfiguration, they cannot
 * stop a determined user from modifying their own app copy.
 */
function checkGuards(env: EnvInput): string[] {
  const problems: string[] = [];

  if (
    env.appEnv !== "production" &&
    env.productionApiUrl &&
    urlOrigin(env.apiUrl) === urlOrigin(env.productionApiUrl)
  ) {
    problems.push(
      `EXPO_PUBLIC_API_URL points at the production API (${urlOrigin(env.productionApiUrl)}), ` +
        `but EXPO_PUBLIC_APP_ENV is "${env.appEnv}". A ${env.appEnv} build must never ` +
        `target production services. Point EXPO_PUBLIC_API_URL at the ${env.appEnv} API, ` +
        `or build with the production profile if production is really intended.`,
    );
  }

  if (env.appEnv === "production" && isLocalHost(env.apiUrl)) {
    problems.push(
      `EXPO_PUBLIC_API_URL is a local address (${env.apiUrl}), but ` +
        `EXPO_PUBLIC_APP_ENV is "production". Set EXPO_PUBLIC_API_URL to the ` +
        `production API URL in the production EAS environment.`,
    );
  }

  if (env.firebaseEmulatorUrl && env.appEnv !== "development") {
    problems.push(
      `EXPO_PUBLIC_FIREBASE_EMULATOR is set, but EXPO_PUBLIC_APP_ENV is ` +
        `"${env.appEnv}". The Firebase emulator may only be used in the ` +
        `development environment. Remove EXPO_PUBLIC_FIREBASE_EMULATOR from ` +
        `the ${env.appEnv} configuration.`,
    );
  }

  if (env.crashTest === "true" && env.appEnv !== "development") {
    problems.push(
      `EXPO_PUBLIC_CRASH_TEST is "true", but EXPO_PUBLIC_APP_ENV is ` +
        `"${env.appEnv}". The controlled crash-test trigger (P0.6) may ` +
        `only be enabled in development builds. Remove EXPO_PUBLIC_CRASH_TEST ` +
        `from the ${env.appEnv} configuration.`,
    );
  }

  if (env.simulatorTestAccount && env.appEnv !== "development") {
    problems.push(
      "EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT may only be set in development builds.",
    );
  }
  if (env.simulatorTestMode === "true" && env.appEnv !== "development") {
    problems.push(
      "EXPO_PUBLIC_SIMULATOR_TEST_MODE may only be enabled in development builds.",
    );
  }
  if (
    env.simulatorLogin === "true" &&
    (env.appEnv !== "development" ||
      env.simulatorTestMode === "true" ||
      !isLocalHost(env.apiUrl) ||
      !env.firebaseEmulatorUrl ||
      !isLocalHost(env.firebaseEmulatorUrl))
  ) {
    problems.push(
      "Simulator login requires development mode, local services and synthetic sign-in disabled.",
    );
  }
  if (env.simulatorTestMode === "true") {
    if (!env.simulatorTestAccount) {
      problems.push(
        "EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT is required when simulator test mode is enabled.",
      );
    }
    if (
      !isLocalHost(env.apiUrl) ||
      !env.firebaseEmulatorUrl ||
      !isLocalHost(env.firebaseEmulatorUrl)
    ) {
      problems.push(
        "Simulator test mode requires a local API and local Firebase Auth Emulator.",
      );
    }
  }

  return problems;
}

function parseConfig(): EnvInput {
  const result = envSchema.safeParse(rawEnv);
  const problems: string[] = [];

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? "");
      const variable = variableNames[field as keyof typeof rawEnv] ?? field;
      const received = rawEnv[field as keyof typeof rawEnv];
      const state =
        received === undefined || received === ""
          ? "is missing or empty"
          : `has an invalid value ("${received}")`;
      problems.push(
        `${variable} ${state}: ${issue.message}. ` +
          `Set it in your local .env file (copy .env.example) or in the ` +
          `matching EAS environment for cloud builds.`,
      );
    }
  } else {
    problems.push(...checkGuards(result.data));
  }

  if (problems.length > 0) {
    throw new Error(
      "Invalid app configuration. Fix the following and rebuild:\n" +
        problems.map((p) => `  - ${p}`).join("\n") +
        "\nSee .env.example and docs/environments-and-builds.md.",
    );
  }

  return result.success ? result.data : (undefined as never);
}

const parsed = parseConfig();

/**
 * The app's validated configuration. Import this instead of reading
 * `process.env` or `@env` anywhere else.
 */
export const config = {
  /** Environment identity of this build: development | preview | production. */
  appEnv: parsed.appEnv,
  isDevelopment: parsed.appEnv === "development",
  isPreview: parsed.appEnv === "preview",
  isProduction: parsed.appEnv === "production",
  /** Base URL of the BeerPassport API (no trailing-slash normalization; consumers append paths). */
  apiUrl: parsed.apiUrl,
  /** Firebase web configuration for Models/firebase.tsx. */
  firebase: {
    apiKey: parsed.firebaseApiKey,
    authDomain: parsed.firebaseAuthDomain,
    projectId: parsed.firebaseProjectId,
    storageBucket: parsed.firebaseStorageBucket,
    messagingSenderId: parsed.firebaseMessagingSenderId,
    appId: parsed.firebaseAppId,
    measurementId: parsed.firebaseMeasurementId,
  },
  /** Firebase Auth emulator URL; only ever set in development (enforced above). */
  firebaseEmulatorUrl: parsed.firebaseEmulatorUrl,
  /** Expo project id for push notifications. */
  expoProjectId: parsed.expoProjectId,
  /**
   * Sentry DSN for error monitoring (P0.6); `undefined` disables
   * monitoring. Read only by `monitoring/index.ts`.
   */
  sentryDsn: parsed.sentryDsn,
  /**
   * Whether the controlled crash-test trigger (P0.6 acceptance) is
   * armed. Can only be true in development builds; the guards above
   * refuse the flag in preview/production configuration.
   */
  crashTestEnabled: parsed.crashTest === "true",
  /**
   * Google Sign-In web OAuth client ID (P0.9); `undefined` disables
   * Google sign-in only. Read only by `auth/providersClient.ts`.
   */
  googleWebClientId: parsed.googleWebClientId,
  /**
   * Firebase Analytics collection flag (P0.11): `true` when
   * `EXPO_PUBLIC_ANALYTICS_ENABLED` is the literal "true", `false`
   * when it is the literal "false", `undefined` when unset (the
   * default build-follows policy applies). Read only by
   * `analytics/index.ts`.
   */
  analyticsEnabled:
    parsed.analyticsEnabled === "true"
      ? true
      : parsed.analyticsEnabled === "false"
        ? false
        : undefined,
  simulatorTestAccount: parsed.simulatorTestAccount,
  simulatorTestMode: parsed.simulatorTestMode === "true",
  simulatorLogin: parsed.simulatorLogin === "true",
} as const;

export type AppConfig = typeof config;
