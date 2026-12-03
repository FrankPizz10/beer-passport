/**
 * Account deletion orchestration (P0.4, hub §14 row P0.4: "recoverable
 * deletion orchestration coordinated with backend").
 *
 * Deletion is two steps against two systems, in a deliberate order:
 *
 * 1. **Backend first.** `DELETE /api/users/` removes the database user
 *    (verified contract, read from the server code: on success it
 *    returns HTTP 200 with the deleted user row; failures are 5xx with
 *    an `{ Error }` body, or a middleware 401). The result is VERIFIED
 *    — the returned row's `uid` must match the signed-in Firebase UID —
 *    before anything else happens. If this step fails or cannot be
 *    verified, the flow stops in a retryable state and the Firebase
 *    identity is NOT touched. (The legacy code deleted the Firebase
 *    user unconditionally after firing the request without reading the
 *    response, which could orphan an identity whose data still existed,
 *    or destroy an identity whose data deletion had failed.)
 * 2. **Firebase identity second.** Only after a verified backend
 *    deletion is the Firebase user deleted. Backend-first is the safe
 *    order: the backend requires a valid token from a live identity
 *    (its auth middleware rejects requests once the DB row is gone),
 *    so deleting the identity first would make the backend step
 *    impossible to authenticate or verify.
 *
 * Partial failure is a first-class state, not an error string: if the
 * backend step succeeded but the identity step fails, the state says
 * exactly that (`partialFailure`: data deleted, identity remains), the
 * completed step is persisted in the injected stage store, and a retry
 * resumes at the identity step only — it never re-runs the backend
 * step (which is not idempotent: a repeat call fails because the row,
 * and with it middleware authorization, is already gone).
 *
 * Firebase may refuse identity deletion with
 * `auth/requires-recent-login`. That is its own state: the user
 * re-authenticates with their existing email/password credential and
 * the flow resumes at the identity step. If deletion still demands a
 * recent login after a successful re-authentication, the flow ends in
 * a terminal `failed` state with support guidance instead of looping.
 *
 * Every dependency is injected, so the whole flow is exercised against
 * mocks in `scripts/test-auth.mjs`. Nothing in this module performs a
 * live operation.
 */

export interface DeletionStageStore {
  /** The UID whose backend deletion already completed, if any. */
  getBackendDeletedUid(): Promise<string | null>;
  setBackendDeletedUid(uid: string): Promise<void>;
  clear(): Promise<void>;
}

export interface AccountDeletionDeps {
  /**
   * Delete the backend account through the typed API client and return
   * the verified response body (the deleted user row). Throws on any
   * failure (HTTP error, network, unverifiable body).
   */
  deleteBackendAccount(): Promise<{ uid: string }>;
  /** Delete the current Firebase user. Throws Firebase-style errors. */
  deleteFirebaseUser(): Promise<void>;
  /** Re-authenticate the current user with email + password. */
  reauthenticateWithPassword(password: string): Promise<void>;
  /** Whether the current user has an email/password credential. */
  hasPasswordProvider(): boolean;
  stageStore: DeletionStageStore;
}

export type DeletionState =
  | { status: "idle" }
  | { status: "deletingBackend" }
  /** Backend step failed or was unverifiable. Retryable; identity untouched. */
  | { status: "backendFailed"; message: string }
  | { status: "deletingIdentity" }
  /**
   * Firebase requires a recent login before it will delete the
   * identity. The backend step is already complete at this point.
   * `message` carries the last re-authentication error, if any.
   */
  | { status: "requiresReauthentication"; message: string | null }
  /**
   * Backend data is deleted but the Firebase identity still exists.
   * Retryable; retry resumes at the identity step only.
   */
  | { status: "partialFailure"; message: string }
  /** Terminal failure; `message` includes support guidance. */
  | { status: "failed"; message: string }
  | { status: "complete" };

const REQUIRES_RECENT_LOGIN = "auth/requires-recent-login";

const SUPPORT_GUIDANCE =
  "Your account data has been deleted, but your sign-in could not be removed. " +
  "Please sign out, sign back in, and try again; if it still fails, contact support.";

function errorCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : null;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export class AccountDeletionFlow {
  private state: DeletionState = { status: "idle" };
  private uid: string | null = null;
  private reauthAttempted = false;
  private onChange: ((state: DeletionState) => void) | null = null;

  constructor(private readonly deps: AccountDeletionDeps) {}

  getState(): DeletionState {
    return this.state;
  }

  /** Observe state changes (React wiring); returns an unsubscribe. */
  subscribe(onChange: (state: DeletionState) => void): () => void {
    this.onChange = onChange;
    return () => {
      if (this.onChange === onChange) this.onChange = null;
    };
  }

  private setState(next: DeletionState): void {
    this.state = next;
    this.onChange?.(next);
  }

  private get busy(): boolean {
    return (
      this.state.status === "deletingBackend" ||
      this.state.status === "deletingIdentity"
    );
  }

  /**
   * Begin (or restart) the deletion flow for `uid`. Safe to call again
   * after `backendFailed`; a persisted stage marker skips the backend
   * step for an identity whose data is already deleted.
   */
  async start(uid: string): Promise<void> {
    if (this.busy || this.state.status === "complete") return;
    this.uid = uid;
    this.reauthAttempted = false;

    const alreadyDeleted = await this.deps.stageStore
      .getBackendDeletedUid()
      .catch(() => null);
    if (alreadyDeleted === uid) {
      await this.deleteIdentityStep();
      return;
    }

    this.setState({ status: "deletingBackend" });
    let deleted: { uid: string };
    try {
      deleted = await this.deps.deleteBackendAccount();
    } catch (error) {
      this.setState({
        status: "backendFailed",
        message: errorMessage(
          error,
          "Your account data could not be deleted. Nothing was removed; please retry.",
        ),
      });
      return;
    }
    if (deleted.uid !== uid) {
      // The backend answered, but not with proof that THIS user's row
      // was deleted. Treat as unverifiable: stop before the identity.
      this.setState({
        status: "backendFailed",
        message:
          "The server response could not be verified, so deletion was stopped before removing your sign-in. Please retry.",
      });
      return;
    }

    // Persist the completed step BEFORE attempting the identity step,
    // so a crash or app restart between the steps resumes correctly.
    await this.deps.stageStore.setBackendDeletedUid(uid).catch(() => {
      // A failed stage write does not undo the verified backend
      // deletion; the in-memory flow still proceeds in the right order.
    });
    await this.deleteIdentityStep();
  }

  /** Retry from a retryable failure state, resuming at the right step. */
  async retry(): Promise<void> {
    if (!this.uid) return;
    if (this.state.status === "backendFailed") {
      await this.start(this.uid);
    } else if (this.state.status === "partialFailure") {
      await this.deleteIdentityStep();
    }
  }

  /**
   * Re-authenticate (email/password) and resume at the identity step.
   * Only valid in the `requiresReauthentication` state.
   */
  async reauthenticateAndResume(password: string): Promise<void> {
    if (this.state.status !== "requiresReauthentication" || this.busy) return;
    try {
      await this.deps.reauthenticateWithPassword(password);
    } catch (error) {
      this.setState({
        status: "requiresReauthentication",
        message: errorMessage(
          error,
          "Re-authentication failed. Check your password and try again.",
        ),
      });
      return;
    }
    this.reauthAttempted = true;
    await this.deleteIdentityStep();
  }

  private async deleteIdentityStep(): Promise<void> {
    this.setState({ status: "deletingIdentity" });
    try {
      await this.deps.deleteFirebaseUser();
    } catch (error) {
      if (errorCode(error) === REQUIRES_RECENT_LOGIN) {
        if (this.reauthAttempted) {
          // Already re-authenticated once and Firebase still refuses:
          // do not loop. Terminal, with guidance.
          this.setState({ status: "failed", message: SUPPORT_GUIDANCE });
        } else if (this.deps.hasPasswordProvider()) {
          this.setState({ status: "requiresReauthentication", message: null });
        } else {
          // No email/password credential to re-authenticate with
          // (e.g. a federated-only account). The client cannot complete
          // this step; say so plainly instead of spinning.
          this.setState({ status: "failed", message: SUPPORT_GUIDANCE });
        }
        return;
      }
      this.setState({
        status: "partialFailure",
        message:
          "Your account data has been deleted, but removing your sign-in failed. " +
          "You are still signed in; retry to finish deleting your account.",
      });
      return;
    }
    await this.deps.stageStore.clear().catch(() => undefined);
    this.setState({ status: "complete" });
  }

  /** Return to idle (e.g. the user backed out of the confirm UI). */
  reset(): void {
    if (this.busy) return;
    this.uid = null;
    this.reauthAttempted = false;
    this.setState({ status: "idle" });
  }
}
