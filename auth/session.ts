/**
 * Explicit session state model (P0.4, hub §14 row P0.4).
 *
 * The session is a small state machine, deliberately free of Firebase
 * and React Native imports so it is headlessly testable and reusable:
 *
 * - `initializing` — the app has not yet heard from the Firebase auth
 *   observer (cold start). No identity is known; consumers must not
 *   treat this as signed-out.
 * - `signedOut` — the observer has confirmed there is no user.
 * - `signedIn` — the observer has confirmed a user; `uid` is the
 *   Firebase UID, which is the authoritative identity for the whole
 *   app. Backend/profile failures NEVER move the session out of this
 *   state (see `auth/profile.ts`): identity is Firebase's, profile data
 *   is a separate concern layered on top.
 * - `recoverableFailure` — Firebase Auth itself could not initialize
 *   (bad config, native module, persistence). This is recoverable via
 *   an explicit retry; it is never a silent or terminal condition.
 *
 * Transitions happen only through `sessionReducer`. In particular,
 * there is intentionally NO event for "API request failed": API and
 * profile outcomes cannot change the session, by design.
 */

export type SessionState =
  | { status: "initializing" }
  | { status: "signedOut" }
  | { status: "signedIn"; uid: string }
  | { status: "recoverableFailure"; message: string };

export type SessionEvent =
  /** The Firebase auth observer reported the current user (or null). */
  | { type: "AUTH_STATE_RESOLVED"; uid: string | null }
  /** Firebase Auth initialization failed before any observer could run. */
  | { type: "INITIALIZATION_FAILED"; message: string }
  /** The user asked to retry after an initialization failure. */
  | { type: "RETRY_INITIALIZATION" };

export const initialSessionState: SessionState = { status: "initializing" };

export function sessionReducer(
  state: SessionState,
  event: SessionEvent,
): SessionState {
  switch (event.type) {
    case "AUTH_STATE_RESOLVED": {
      // An observer report is authoritative from every state: it ends
      // initialization, confirms sign-in/out, and recovers the session
      // from an initialization failure once the retry re-attached the
      // observer.
      if (event.uid === null) {
        return state.status === "signedOut" ? state : { status: "signedOut" };
      }
      return state.status === "signedIn" && state.uid === event.uid
        ? state
        : { status: "signedIn", uid: event.uid };
    }
    case "INITIALIZATION_FAILED": {
      // Only meaningful before an identity is known; a later observer
      // report still wins, so never clobber a live session.
      if (state.status === "signedIn" || state.status === "signedOut") {
        return state;
      }
      return { status: "recoverableFailure", message: event.message };
    }
    case "RETRY_INITIALIZATION": {
      if (state.status !== "recoverableFailure") return state;
      return { status: "initializing" };
    }
  }
}

/** The signed-in Firebase UID, or null in every other state. */
export function sessionUid(state: SessionState): string | null {
  return state.status === "signedIn" ? state.uid : null;
}
