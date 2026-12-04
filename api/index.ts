/**
 * App-wired API client singleton (P0.3).
 *
 * This is the only place the generic `ApiClient` is bound to app
 * specifics: the base URL from the validated config module
 * (`Constants/env.ts`, P0.2), the Firebase token adapter, and the client
 * metadata plumbing. Domain API modules (e.g. `features/beers/api.ts`)
 * receive a client built by `createBeersApi(api)`; tests build their own
 * client with a mock transport instead of importing this module.
 */
import { config } from "../Constants/env";
import { ApiClient } from "./client";
import { firebaseAuthTokenProvider } from "./auth";
import { metadataHeaders } from "./metadata";

export const api = new ApiClient({
  baseUrl: config.apiUrl,
  auth: firebaseAuthTokenProvider,
  metadataHeaders,
});

export { ApiClient } from "./client";
export {
  ApiError,
  isApiError,
  isApiErrorKind,
  isRetryableApiError,
} from "./errors";
export type { ApiErrorKind } from "./errors";
export type { AuthTokenProvider, RequestOptions } from "./types";
