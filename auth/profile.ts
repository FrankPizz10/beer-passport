/**
 * Backend profile loading, kept separate from authentication (P0.4).
 *
 * The Firebase UID is the identity. The backend user row ("profile":
 * id, user_name, privacy flag) is data layered on top of a signed-in
 * session, loaded through the typed API client. The two concerns fail
 * independently:
 *
 * - A failed profile request (backend outage, 5xx, offline) produces a
 *   retryable `error` profile state. It NEVER touches the session: the
 *   user stays signed in with the same UID, and `retry()` re-runs the
 *   load for the same identity once the backend recovers.
 * - A profile result is only ever applied to the UID it was requested
 *   for: a generation counter drops late completions after sign-out or
 *   an account switch, so one user's profile can never render under
 *   another user's session.
 *
 * This module is free of Firebase/React Native imports (the fetcher is
 * injected) so the behavior is headlessly testable; the app wiring
 * lives in `auth/AuthContext.tsx`.
 *
 * P0.9 added one distinction the P0.4 loader did not need: a profile
 * that does not exist (the fetcher rejects with
 * `ProfileNotFoundError`) is NOT an outage. It is the recoverable
 * "signed in, no profile yet" state produced by an interrupted
 * sign-up or a first social sign-in, and it lands in the dedicated
 * `missing` state so the app can route the user to profile completion
 * (`auth/provisioning.ts`) instead of an error retry. Every other
 * failure remains the retryable `error` state.
 *
 * The 404 this relies on is a real server contract, not an accident
 * of status codes (P0.9 review finding 1): `GET /api/userbyuid` is
 * the self-profile read — it takes no client-supplied uid and returns
 * only the caller's own row — and the server's auth middleware
 * deliberately lets a VERIFIED identity with no database row reach
 * it, so the handler answers 404 for "your profile does not exist
 * yet". A genuinely invalid token still fails verification in the
 * middleware and answers 401, which the API client maps to its
 * `authentication` kind: that lands here as an ordinary (retryable)
 * load failure, NEVER as `missing`, so bad credentials can never be
 * mistaken for a missing profile and routed to completion.
 */

/**
 * Thrown by the injected fetcher when the backend authoritatively
 * reports that no profile row exists for the UID (HTTP 404). The
 * wiring in `auth/AuthContext.tsx` translates the API client's
 * `notFound` error into this type (via `translateProfileFetchError`);
 * any other rejection is treated as a (retryable) load failure.
 */
export class ProfileNotFoundError extends Error {
  constructor(message = "No profile exists for this user.") {
    super(message);
    this.name = "ProfileNotFoundError";
  }
}

/**
 * Translate an API-client rejection from the profile read into the
 * fetcher contract this loader understands: the client's `notFound`
 * kind (HTTP 404, the server's unambiguous "no profile row for your
 * own uid") becomes `ProfileNotFoundError`; everything else —
 * including the `authentication` kind a genuinely invalid token
 * produces — passes through unchanged as a retryable failure.
 */
export function translateProfileFetchError(error: unknown): Error {
  const kind = (error as { kind?: unknown } | null)?.kind;
  if (kind === "notFound") {
    return new ProfileNotFoundError();
  }
  return error instanceof Error
    ? error
    : new Error("The profile request failed.");
}

/** The backend user row, as returned by `GET /api/userbyuid`. */
export interface ProfileData {
  id: number;
  user_name: string;
  private: boolean;
  [key: string]: unknown;
}

export type ProfileState =
  /** No signed-in identity, or profile loading has been reset. */
  | { status: "idle" }
  | { status: "loading"; uid: string }
  | { status: "loaded"; uid: string; profile: ProfileData }
  /**
   * The backend confirmed there is no profile row for this UID yet
   * (P0.9). The session is unaffected; the user completes profile
   * provisioning to resolve it.
   */
  | { status: "missing"; uid: string }
  /** Retryable failure; the session is unaffected. */
  | { status: "error"; uid: string; message: string };

export type ProfileFetcher = (uid: string) => Promise<ProfileData>;

const PROFILE_ERROR_MESSAGE =
  "Your profile could not be loaded. You are still signed in; check your connection and retry.";

export class ProfileLoader {
  private state: ProfileState = { status: "idle" };
  private generation = 0;
  private onChange: ((state: ProfileState) => void) | null = null;

  constructor(private readonly fetchProfile: ProfileFetcher) {}

  getState(): ProfileState {
    return this.state;
  }

  /** Observe state changes (React wiring); returns an unsubscribe. */
  subscribe(onChange: (state: ProfileState) => void): () => void {
    this.onChange = onChange;
    return () => {
      if (this.onChange === onChange) this.onChange = null;
    };
  }

  private setState(next: ProfileState): void {
    this.state = next;
    this.onChange?.(next);
  }

  /**
   * Load (or reload) the profile for `uid`. A no-op when the profile
   * for this exact UID is already loaded or already loading. From the
   * `missing` state a fresh load IS started: the row may have been
   * created since (profile completion just ran), and re-checking is
   * how the loader observes it.
   */
  loadFor(uid: string): void {
    if (
      (this.state.status === "loaded" || this.state.status === "loading") &&
      this.state.uid === uid
    ) {
      return;
    }
    this.beginLoad(uid);
  }

  /**
   * Force a fresh load for `uid`, even when a result (or an in-flight
   * load) for the same UID already exists. Used right after profile
   * creation: any earlier answer — above all a `missing` recorded
   * before the row existed — is known-stale, and the app must observe
   * the new row without an app restart (P0.9 review finding 1). The
   * generation bump invalidates the superseded in-flight load, so a
   * late pre-create answer can never overwrite the fresh one.
   */
  refreshFor(uid: string): void {
    this.beginLoad(uid);
  }

  private beginLoad(uid: string): void {
    const generation = ++this.generation;
    this.setState({ status: "loading", uid });
    this.fetchProfile(uid).then(
      (profile) => {
        if (generation !== this.generation) return; // stale: identity moved on
        this.setState({ status: "loaded", uid, profile });
      },
      (error) => {
        if (generation !== this.generation) return; // stale: identity moved on
        if (error instanceof ProfileNotFoundError) {
          this.setState({ status: "missing", uid });
        } else {
          this.setState({
            status: "error",
            uid,
            message: PROFILE_ERROR_MESSAGE,
          });
        }
      },
    );
  }

  /**
   * Re-run the load after an `error` state, for the same UID. Also
   * valid from `missing`: profile completion re-checks through here
   * once the row has been provisioned.
   */
  retry(): void {
    if (this.state.status !== "error" && this.state.status !== "missing") {
      return;
    }
    const { uid } = this.state;
    this.state = { status: "idle" };
    this.loadFor(uid);
  }

  /** Drop all profile state (sign-out or account switch). */
  reset(): void {
    this.generation += 1; // invalidate any in-flight completion
    if (this.state.status !== "idle") {
      this.setState({ status: "idle" });
    }
  }
}
