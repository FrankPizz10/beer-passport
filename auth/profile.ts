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
 * lives in `Controllers/AuthContext.tsx`.
 */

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
   * for this exact UID is already loaded or already loading.
   */
  loadFor(uid: string): void {
    if (
      (this.state.status === "loaded" || this.state.status === "loading") &&
      this.state.uid === uid
    ) {
      return;
    }
    const generation = ++this.generation;
    this.setState({ status: "loading", uid });
    this.fetchProfile(uid).then(
      (profile) => {
        if (generation !== this.generation) return; // stale: identity moved on
        this.setState({ status: "loaded", uid, profile });
      },
      () => {
        if (generation !== this.generation) return; // stale: identity moved on
        this.setState({ status: "error", uid, message: PROFILE_ERROR_MESSAGE });
      },
    );
  }

  /** Re-run the load after an `error` state, for the same UID. */
  retry(): void {
    if (this.state.status !== "error") return;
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
