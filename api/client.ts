/**
 * Centralized, typed API client (P0.3). Native `fetch` only — no Axios.
 *
 * All app HTTP traffic to the BeerPassport API goes through this client
 * (new code must not call `fetch` directly; see AGENTS.md). It replaces
 * the duplicated fetch/token logic that V1 spread across
 * `Models/Requests.ts`, the controllers, and the screens, where errors
 * were logged and swallowed, HTTP statuses were mostly unchecked, and
 * `"Bearer " + token` could send the literal header `Bearer undefined`
 * whenever `auth.currentUser` was null.
 *
 * Behavior contract (see `docs/api-and-data.md` for the full guide):
 * - Base URL comes from the caller (the app wires `Constants/env.ts`).
 * - Authenticated requests get their token from the injected
 *   `AuthTokenProvider`; with no token the request fails BEFORE the
 *   network with an `authentication` error. `Bearer undefined` is
 *   impossible by construction.
 * - On HTTP 401 the token is force-refreshed ONCE and the request is
 *   retried ONCE, only for idempotent methods (GET/HEAD) or requests that
 *   explicitly opt in via `retryOnAuthRefresh`. No retry loops.
 * - Every response status is validated and mapped onto the `ApiError`
 *   taxonomy (`api/errors.ts`), including the backend's application-level
 *   `{ Error: "..." }` bodies — with an error status AND inside HTTP 200.
 * - Requests are cancellable via AbortSignal and time out (default 15s).
 *   The timeout and the caller's signal stay armed until the response
 *   body has been fully read, not just until headers arrive, so a body
 *   that stalls mid-download still times out (`timeout`) or cancels
 *   (`cancelled`) instead of hanging forever.
 * - The client never logs. Errors never contain tokens, headers, request
 *   bodies, or response payloads.
 */
import { ApiError } from "./errors";
import type { ApiClientOptions, HttpMethod, RequestOptions } from "./types";

const IDEMPOTENT_METHODS: ReadonlySet<HttpMethod> = new Set(["GET", "HEAD"]);

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/** Extracts the backend's error message from a parsed body, if present. */
function serverMessageFrom(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const record = body as Record<string, unknown>;
  // Route handlers use { Error: "..." }; the auth middleware uses
  // { message: "..." }. Both are the server's own short error strings.
  if (typeof record.Error === "string") return record.Error;
  if (typeof record.message === "string") return record.message;
  return undefined;
}

function hasApplicationError(body: unknown): body is { Error: string } {
  return (
    typeof body === "object" &&
    body !== null &&
    typeof (body as Record<string, unknown>).Error === "string"
  );
}

/** Parses a Retry-After header (delay-seconds or HTTP-date) into ms. */
function parseRetryAfterMs(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const dateMs = Date.parse(value);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - Date.now());
  return undefined;
}

function errorForStatus(
  status: number,
  serverMessage: string | undefined,
  retryAfterMs: number | undefined,
): ApiError {
  const detail = serverMessage ?? `HTTP ${status}`;
  switch (status) {
    case 401:
      return new ApiError(
        "authentication",
        `Authentication failed: ${detail}`,
        {
          status,
          serverMessage,
        },
      );
    case 403:
      return new ApiError("authorization", `Not allowed: ${detail}`, {
        status,
        serverMessage,
      });
    case 404:
      return new ApiError("notFound", `Not found: ${detail}`, {
        status,
        serverMessage,
      });
    case 400:
    case 422:
      return new ApiError("validation", `Invalid request: ${detail}`, {
        status,
        serverMessage,
      });
    case 429:
      return new ApiError("rateLimit", `Rate limited: ${detail}`, {
        status,
        serverMessage,
        retryAfterMs,
      });
    default:
      if (status >= 500 && status <= 599) {
        return new ApiError("server", `Server error: ${detail}`, {
          status,
          serverMessage,
        });
      }
      return new ApiError(
        "unexpected",
        `Unexpected HTTP status ${status}: ${detail}`,
        {
          status,
          serverMessage,
        },
      );
  }
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly options: ApiClientOptions;
  private readonly fetchFn: typeof fetch;

  constructor(options: ApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.options = options;
    this.fetchFn = options.fetchFn ?? ((...args) => fetch(...args));
  }

  /**
   * Public entry point: runs the request and, on an ultimate
   * `ApiError`, notifies the optional `onError` hook exactly once
   * (P0.6 monitoring wiring) before rethrowing. The hook is
   * observational only — it cannot swallow or alter the failure.
   */
  async request<T>(request: RequestOptions<T>): Promise<T> {
    try {
      return await this.executeRequest(request);
    } catch (error) {
      if (error instanceof ApiError && this.options.onError) {
        try {
          this.options.onError(error, {
            method: request.method ?? "GET",
            path: request.path,
          });
        } catch {
          // A reporting hook must never change request behavior.
        }
      }
      throw error;
    }
  }

  private async executeRequest<T>(request: RequestOptions<T>): Promise<T> {
    const method = request.method ?? "GET";
    const needsAuth = request.auth ?? true;

    let token: string | null = null;
    if (needsAuth) {
      token = await this.getToken(false, request.signal);
      if (!token) {
        // Fail before the network. This is the guarantee that replaces
        // V1's "Bearer " + token concatenation.
        throw new ApiError(
          "authentication",
          "This request requires a signed-in user, but no Firebase ID token " +
            "is available. The request was not sent.",
        );
      }
    }

    const first = await this.send(request, method, token);
    if (first.response.status !== 401 || !needsAuth) {
      return this.finish<T>(request, first);
    }

    // HTTP 401: one bounded refresh + one retry, only when safe.
    const mayRetry =
      IDEMPOTENT_METHODS.has(method) || request.retryOnAuthRefresh === true;
    if (!mayRetry) {
      return this.finish<T>(request, first);
    }
    const refreshed = await this.getToken(true, request.signal);
    if (!refreshed || refreshed === token) {
      return this.finish<T>(request, first);
    }
    const second = await this.send(request, method, refreshed);
    return this.finish<T>(request, second);
  }

  get<T>(path: string, options?: Omit<RequestOptions<T>, "method" | "path">) {
    return this.request<T>({ ...options, method: "GET", path });
  }

  post<T>(path: string, options?: Omit<RequestOptions<T>, "method" | "path">) {
    return this.request<T>({ ...options, method: "POST", path });
  }

  put<T>(path: string, options?: Omit<RequestOptions<T>, "method" | "path">) {
    return this.request<T>({ ...options, method: "PUT", path });
  }

  patch<T>(path: string, options?: Omit<RequestOptions<T>, "method" | "path">) {
    return this.request<T>({ ...options, method: "PATCH", path });
  }

  delete<T>(
    path: string,
    options?: Omit<RequestOptions<T>, "method" | "path">,
  ) {
    return this.request<T>({ ...options, method: "DELETE", path });
  }

  /** Token retrieval that maps provider failures onto the taxonomy. */
  private async getToken(
    forceRefresh: boolean,
    signal?: AbortSignal,
  ): Promise<string | null> {
    if (signal?.aborted) {
      throw new ApiError("cancelled", "The request was cancelled.");
    }
    if (!this.options.auth) return null;
    try {
      const token = await this.options.auth.getIdToken(forceRefresh);
      return token && token.length > 0 ? token : null;
    } catch (error) {
      throw new ApiError(
        "authentication",
        forceRefresh
          ? "Refreshing the session token failed. The user may need to sign in again."
          : "Retrieving the session token failed.",
        { cause: error },
      );
    }
  }

  private buildUrl(request: RequestOptions<unknown>): string {
    const path = request.path.startsWith("/")
      ? request.path
      : `/${request.path}`;
    const url = new URL(`${this.baseUrl}${path}`);
    if (request.query) {
      for (const [key, value] of Object.entries(request.query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  /**
   * One network attempt. Returns the response plus its parsed body
   * (parsing happens here so the 401 path does not consume a body twice;
   * each attempt reads only its own response).
   */
  private async send(
    request: RequestOptions<unknown>,
    method: HttpMethod,
    token: string | null,
  ): Promise<{ response: Response; body: unknown; bodyParseFailed: boolean }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...this.options.metadataHeaders?.(),
    };
    if (request.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const timeoutMs =
      request.timeoutMs ?? this.options.defaultTimeoutMs ?? 15_000;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const callerSignal = request.signal;
    const onCallerAbort = () => controller.abort();
    if (callerSignal) {
      if (callerSignal.aborted) {
        clearTimeout(timer);
        throw new ApiError("cancelled", "The request was cancelled.");
      }
      callerSignal.addEventListener("abort", onCallerAbort);
    }

    // The timeout timer and the caller-signal linkage stay armed across
    // BOTH the fetch and the full body read, and are cleaned up exactly
    // once, in `finally`, after the body has been consumed or the
    // attempt has failed. Arming them only until fetch() resolves would
    // leave a body that stalls after headers hanging forever, and a
    // caller abort during the read would be ignored. Aborting the
    // controller interrupts an in-progress body read because the read
    // runs on the same signal that was passed to fetch.
    let response: Response;
    let text: string;
    try {
      response = await this.fetchFn(this.buildUrl(request), {
        method,
        headers,
        body:
          request.body !== undefined ? JSON.stringify(request.body) : undefined,
        signal: controller.signal,
      });
      text = await response.text();
    } catch (error) {
      if (isAbortError(error)) {
        if (timedOut) {
          throw new ApiError(
            "timeout",
            `The request timed out after ${timeoutMs} ms.`,
            { cause: error },
          );
        }
        throw new ApiError("cancelled", "The request was cancelled.", {
          cause: error,
        });
      }
      throw new ApiError(
        "network",
        "The request could not be completed. The device may be offline, " +
          "or the API could not be reached.",
        { cause: error },
      );
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    }

    if (text.length === 0) {
      return { response, body: undefined, bodyParseFailed: false };
    }
    try {
      return { response, body: JSON.parse(text), bodyParseFailed: false };
    } catch {
      return { response, body: undefined, bodyParseFailed: true };
    }
  }

  /** Maps a completed attempt onto a value or a typed ApiError. */
  private finish<T>(
    request: RequestOptions<T>,
    attempt: { response: Response; body: unknown; bodyParseFailed: boolean },
  ): T {
    const { response, body, bodyParseFailed } = attempt;
    const status = response.status;

    if (status === 204) {
      return undefined as T;
    }

    if (!response.ok) {
      throw errorForStatus(
        status,
        bodyParseFailed ? undefined : serverMessageFrom(body),
        parseRetryAfterMs(response.headers.get("Retry-After")),
      );
    }

    if (bodyParseFailed) {
      throw new ApiError(
        "validation",
        "The server returned a response that was not valid JSON.",
        { status },
      );
    }

    // The backend's application-level error convention: an HTTP 200 body
    // of { Error: "..." } is a failure, not data.
    if (hasApplicationError(body)) {
      throw new ApiError("application", body.Error, {
        status,
        serverMessage: body.Error,
      });
    }

    if (request.schema) {
      const parsed = request.schema.safeParse(body);
      if (!parsed.success) {
        const summary = parsed.error.issues
          .map(
            (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
          )
          .join("; ");
        throw new ApiError(
          "validation",
          `The server response did not match the expected shape. ${summary}`,
          { status },
        );
      }
      return parsed.data;
    }

    return body as T;
  }
}
