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
 * **UID binding (P1 review fix).** Every step is bound to the Firebase
 * UID that initiated the flow (`expectedUid`). It is passed to every
 * dependency, and before EACH destructive operation (the backend
 * delete call, the Firebase identity delete) and before
 * re-authentication the flow verifies — via the injected
 * `getCurrentUid()` — that the live session is still that same user.
 * If the session changed (sign-out or account switch, including while
 * the backend request was in flight), the flow aborts into
 * `abortedSessionChanged` and performs no further destructive call:
 * another account's backend row and identity are never targeted. The
 * wiring (`auth/deletionClient.ts`) repeats the check at the point of
 * each real operation and throws `auth/session-changed`, which the
 * flow maps to the same abort state.
 *
 * **Stage persistence failure (P1 review fix).** Persisting the
 * completed backend step can itself fail (storage error). That
 * failure is an explicit state (`stagePersistenceFailed`), never
 * swallowed: the backend success is known in memory for the life of
 * this process, so the backend step is never re-run in-process
 * regardless of persistence, and the user is told the data is deleted,
 * the marker could not be saved, and the identity still needs removal,
 * with an explicit action to continue at the identity step. If the app
 * restarts with NO persisted marker after a backend success, the
 * client cannot know the step already ran; a fresh backend attempt
 * then fails with the middleware 401, which is indistinguishable from
 * a genuine authorization failure. That case lands in
 * `backendAmbiguous` (identity NOT deleted on an unverified backend
 * state) and can only be closed by a backend change — an idempotency
 * key or a deletion-status read — documented in
 * `docs/auth-and-account-deletion.md`.
 *
 * Firebase may refuse identity deletion with
 * `auth/requires-recent-login`. That is its own state: the user
 * re-authenticates — with their email/password credential, or, for
 * an account without one, with a fresh credential from its social
 * provider (P0.9 review finding 3) — and the flow resumes at the
 * identity step. If deletion still demands a recent login after a
 * successful re-authentication, the flow ends in a terminal `failed`
 * state with support guidance instead of looping.
 *
 * **Single-flight (P1 review fix).** Every public entry point
 * (`start`, `retry`, `reauthenticateAndResume`) holds a synchronous
 * in-flight guard from its first synchronous instant until the run
 * fully settles. The state-based busy check alone was not enough:
 * `start` reads the persisted stage store before it can enter a busy
 * state, and `reauthenticateAndResume` awaits the re-authentication
 * while still in a non-busy state, so two overlapping calls could
 * both pass the check and both reach a destructive step — issuing
 * the non-idempotent backend DELETE (or the identity delete) twice.
 * With the guard, a duplicate call is turned away immediately and
 * cannot reset, overwrite, or resurrect state: when the in-flight
 * run completes, its outcome is the flow's final state.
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
   * The UID of the currently signed-in Firebase user, or null when
   * signed out. Read live at each check; the flow compares it against
   * the UID that initiated the deletion before every destructive step.
   */
  getCurrentUid(): string | null;
  /**
   * Delete the backend account of `expectedUid` through the typed API
   * client and return the verified response body (the deleted user
   * row). Throws on any failure (HTTP error, network, unverifiable
   * body).
   */
  deleteBackendAccount(expectedUid: string): Promise<{ uid: string }>;
  /**
   * Delete the Firebase identity of `expectedUid`. Throws
   * Firebase-style errors.
   */
  deleteFirebaseUser(expectedUid: string): Promise<void>;
  /** Re-authenticate `expectedUid` with email + password. */
  reauthenticateWithPassword(
    expectedUid: string,
    password: string,
  ): Promise<void>;
  /** Whether `expectedUid` has an email/password credential. */
  hasPasswordProvider(expectedUid: string): boolean;
  /**
   * Re-authenticate `expectedUid` with a fresh credential from one
   * of its social providers (P0.9 review finding 3). The wiring runs
   * the provider's native flow and re-authenticates the CURRENT user
   * with the resulting credential. Rejects with `provider/cancelled`
   * when the user backs out of the provider sheet (a resumable
   * cancellation, not a failure), with `auth/session-changed` when
   * the live session is no longer `expectedUid`, and with Firebase
   * codes (e.g. `auth/user-mismatch`) when the provider account
   * presented is not the account being deleted.
   */
  reauthenticateWithProvider?(
    expectedUid: string,
    provider: DeletionReauthProvider,
  ): Promise<void>;
  /**
   * The social provider `expectedUid` can re-authenticate with, or
   * null when it has none. Consulted only when the account has no
   * email/password credential (the password path stays the default
   * for accounts that have one).
   */
  reauthProvider?(expectedUid: string): DeletionReauthProvider | null;
  stageStore: DeletionStageStore;
}

/** The social providers deletion re-authentication can use. */
export type DeletionReauthProvider = "google.com" | "apple.com";

export type DeletionState =
  | { status: "idle" }
  | { status: "deletingBackend" }
  /** Backend step failed or was unverifiable. Retryable; identity untouched. */
  | { status: "backendFailed"; message: string }
  /**
   * The backend step failed with an authorization error (HTTP 401).
   * Either the session is genuinely unauthorized, or the backend step
   * already completed in a previous process and its stage marker was
   * lost — the middleware answers both the same way, so the client
   * cannot tell them apart. The identity is NOT deleted from this
   * state; `message` carries the recovery guidance.
   */
  | { status: "backendAmbiguous"; message: string }
  | { status: "deletingIdentity" }
  /**
   * The backend step succeeded, but persisting that fact to the stage
   * store failed. The success is known in memory: the backend step
   * will not be re-run in this process, and the flow can continue at
   * the identity step. `message` tells the user exactly that.
   */
  | { status: "stagePersistenceFailed"; message: string }
  /**
   * The signed-in account changed (sign-out or account switch) after
   * the flow started, so it aborted before performing a destructive
   * operation under the wrong identity. `backendDeleted` says whether
   * the backend step had already completed for the initiating user;
   * `stagePersisted` whether that completion is recorded on device.
   */
  | {
      status: "abortedSessionChanged";
      backendDeleted: boolean;
      stagePersisted: boolean;
      message: string;
    }
  /**
   * Firebase requires a recent login before it will delete the
   * identity. The backend step is already complete at this point.
   * `message` carries the last re-authentication error, if any.
   * `provider` is null for email/password re-authentication, or the
   * social provider the user must re-authenticate with when the
   * account has no password credential.
   */
  | {
      status: "requiresReauthentication";
      message: string | null;
      provider: DeletionReauthProvider | null;
    }
  /**
   * Backend data is deleted but the Firebase identity still exists.
   * Retryable; retry resumes at the identity step only.
   * `stagePersisted` says whether the completed backend step is
   * recorded on device (false when the stage write failed, in which
   * case a restart may not resume automatically).
   */
  | { status: "partialFailure"; stagePersisted: boolean; message: string }
  /** Terminal failure; `message` includes support guidance. */
  | { status: "failed"; message: string }
  | { status: "complete" };

const REQUIRES_RECENT_LOGIN = "auth/requires-recent-login";

/**
 * The provider adapters' cancellation code (the same string
 * `auth/providers.ts` exports as PROVIDER_CANCELLED_CODE; repeated
 * here so this module stays dependency-free). The wiring rethrows
 * it unchanged from the provider re-authentication dependency.
 */
const PROVIDER_CANCELLED_CODE = "provider/cancelled";

/** Thrown by the wiring when its own point-of-operation UID check fails. */
export const SESSION_CHANGED_CODE = "auth/session-changed";

const SUPPORT_GUIDANCE =
  "Your account data has been deleted, but your sign-in could not be removed. " +
  "Please sign out, sign back in, and try again; if it still fails, contact support.";

const AMBIGUOUS_BACKEND_MESSAGE =
  "Your account data may already have been deleted, but that could not be verified, " +
  "so your sign-in was not removed. Sign out, sign back in, and try deleting once more. " +
  "If you see this message again, please contact support and tell them your account data may already be deleted.";

const STAGE_PERSISTENCE_MESSAGE =
  "Your account data has been deleted, but the app could not save its progress on this device. " +
  "Tap Continue to remove your sign-in now. Please finish before closing the app: " +
  "without the saved progress, deletion may not resume automatically after a restart.";

function errorCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : null;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function isSessionChangedError(error: unknown): boolean {
  return errorCode(error) === SESSION_CHANGED_CODE;
}

/**
 * Whether a backend-step failure is an authorization failure (the API
 * client's `authentication` kind / HTTP 401). After the client's own
 * bounded token refresh, a surviving 401 from `DELETE /api/users/` is
 * either a genuinely unauthorized session or the middleware rejecting
 * an identity whose row is already deleted — indistinguishable.
 */
function isAuthenticationFailure(error: unknown): boolean {
  const e = error as { kind?: unknown; status?: unknown } | null;
  return e?.kind === "authentication" || e?.status === 401;
}

export class AccountDeletionFlow {
  private state: DeletionState = { status: "idle" };
  private uid: string | null = null;
  private reauthAttempted = false;
  /**
   * In-memory record that the backend step already succeeded for this
   * UID in THIS process. Authoritative regardless of the stage store:
   * while it is set, the non-idempotent backend step is never re-run.
   */
  private backendCompletedUid: string | null = null;
  /** Whether the completed backend step is persisted on device. */
  private stagePersisted = false;
  /**
   * Synchronous single-flight guard: set at the top of every public
   * entry point, before any asynchronous work, and held until the
   * run settles. While it is set, overlapping entry-point calls are
   * turned away, so no second run can reach a destructive step or
   * clobber the in-flight run's state. The busy states
   * (`deletingBackend` / `deletingIdentity`) are only ever entered
   * under this guard, but they are entered after awaited work (the
   * stage-store read, re-authentication), which is exactly the window
   * this flag closes.
   */
  private inFlight = false;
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
   * Whether the live session is still the user the flow is bound to.
   * Fails closed: any doubt (signed out, different UID, a throwing
   * provider) counts as a change, because the check guards destructive
   * operations.
   */
  private sessionMatches(expectedUid: string): boolean {
    try {
      return this.deps.getCurrentUid() === expectedUid;
    } catch {
      return false;
    }
  }

  /** Abort because the session no longer matches the initiating user. */
  private abortSessionChanged(backendDeleted: boolean): void {
    let message: string;
    if (!backendDeleted) {
      message =
        "Deletion was stopped because the signed-in account changed. Nothing was deleted. " +
        "Sign in as the account you want to delete and try again.";
    } else if (this.stagePersisted) {
      message =
        "Your account data has been deleted, but removing your sign-in was stopped because the signed-in account changed. " +
        "Sign back in as that account and open Delete Account again — it will resume at removing your sign-in.";
    } else {
      message =
        "Your account data has been deleted, but removing your sign-in was stopped because the signed-in account changed, " +
        "and the app could not save its progress on this device. Sign back in as that account and try again; " +
        "if it cannot finish, contact support — your account data is already deleted.";
    }
    this.setState({
      status: "abortedSessionChanged",
      backendDeleted,
      stagePersisted: this.stagePersisted,
      message,
    });
  }

  /** Persist the completed backend step; reports success, never throws. */
  private async persistStage(uid: string): Promise<boolean> {
    try {
      await this.deps.stageStore.setBackendDeletedUid(uid);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Begin (or restart) the deletion flow for `uid`. Safe to call again
   * after `backendFailed`; a persisted stage marker — or this
   * process's own record of a completed backend step — skips the
   * backend step for an identity whose data is already deleted.
   *
   * Single-flight: the guard is taken synchronously, before the
   * stage-store read below, so overlapping `start` calls (a double
   * tap, a remount race) can never both reach the non-idempotent
   * backend DELETE. A call that arrives while a run is in flight is
   * ignored; the in-flight run's outcome stands.
   */
  async start(uid: string): Promise<void> {
    if (this.inFlight || this.state.status === "complete") return;
    this.inFlight = true;
    try {
      await this.runStart(uid);
    } finally {
      this.inFlight = false;
    }
  }

  private async runStart(uid: string): Promise<void> {
    this.uid = uid;
    this.reauthAttempted = false;

    // A backend step that already succeeded (in this process, or in a
    // previous one per the persisted marker) is NEVER re-run.
    if (this.backendCompletedUid === uid) {
      await this.deleteIdentityStep();
      return;
    }
    const alreadyDeleted = await this.deps.stageStore
      .getBackendDeletedUid()
      .catch(() => null);
    if (alreadyDeleted === uid) {
      this.backendCompletedUid = uid;
      this.stagePersisted = true;
      await this.deleteIdentityStep();
      return;
    }
    this.stagePersisted = false;

    // UID binding: verify the live session is still the initiating
    // user BEFORE the destructive backend call. A sign-out or account
    // switch since the flow was requested aborts it here, so no other
    // account's row is ever targeted.
    if (!this.sessionMatches(uid)) {
      this.abortSessionChanged(false);
      return;
    }

    this.setState({ status: "deletingBackend" });
    let deleted: { uid: string };
    try {
      deleted = await this.deps.deleteBackendAccount(uid);
    } catch (error) {
      if (isSessionChangedError(error)) {
        this.abortSessionChanged(false);
        return;
      }
      if (isAuthenticationFailure(error)) {
        // The 401 ambiguity: genuinely unauthorized, or the backend
        // step already ran in a previous process whose stage marker
        // was lost. Either way the backend state is unverified, so the
        // identity is not deleted and the backend step is not blindly
        // retried from here.
        this.setState({
          status: "backendAmbiguous",
          message: AMBIGUOUS_BACKEND_MESSAGE,
        });
        return;
      }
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

    // The backend step HAS succeeded for this UID. Record it in memory
    // first: from here on, this process never re-runs it, whatever
    // happens with persistence or the session.
    this.backendCompletedUid = uid;

    // Persist the completed step BEFORE attempting the identity step,
    // so a crash or app restart between the steps resumes correctly.
    // A failed write is an explicit outcome, handled below — never
    // swallowed.
    this.stagePersisted = await this.persistStage(uid);

    // The session may have changed while the backend request was in
    // flight. Re-verify before the identity step: the Firebase
    // deletion must never run under a different session.
    if (!this.sessionMatches(uid)) {
      this.abortSessionChanged(true);
      return;
    }

    if (!this.stagePersisted) {
      // The user must be told the data is gone, the marker is not,
      // and the identity still needs removal — with an explicit
      // action (retry/continue) that proceeds in-process, where the
      // completed step is known and cannot be re-run.
      this.setState({
        status: "stagePersistenceFailed",
        message: STAGE_PERSISTENCE_MESSAGE,
      });
      return;
    }
    await this.deleteIdentityStep();
  }

  /** Retry from a retryable failure state, resuming at the right step. */
  async retry(): Promise<void> {
    if (!this.uid || this.inFlight) return;
    if (this.state.status === "backendFailed") {
      // `start` takes the single-flight guard itself.
      await this.start(this.uid);
    } else if (
      this.state.status === "partialFailure" ||
      this.state.status === "stagePersistenceFailed"
    ) {
      this.inFlight = true;
      try {
        await this.deleteIdentityStep();
      } finally {
        this.inFlight = false;
      }
    }
    // `backendAmbiguous` and `abortedSessionChanged` are deliberately
    // not retryable in place: the first needs a fresh, explicit start
    // (after re-signing-in), the second a fresh flow for the correct
    // account.
  }

  /**
   * Re-authenticate (email/password) and resume at the identity step.
   * Only valid in the `requiresReauthentication` state.
   */
  async reauthenticateAndResume(password: string): Promise<void> {
    if (
      this.inFlight ||
      this.busy ||
      this.state.status !== "requiresReauthentication"
    )
      return;
    // The state stays `requiresReauthentication` (not a busy state)
    // while the re-authentication below is awaited, so the state
    // check alone would let an overlapping call through to a second
    // identity deletion. Hold the single-flight guard across the
    // whole continuation instead.
    this.inFlight = true;
    try {
      await this.runReauthenticateAndResume(password);
    } finally {
      this.inFlight = false;
    }
  }

  private async runReauthenticateAndResume(password: string): Promise<void> {
    const uid = this.uid;
    if (!uid) return;
    // UID binding: never re-authenticate a different (or signed-out)
    // session than the one that initiated the deletion.
    if (!this.sessionMatches(uid)) {
      this.abortSessionChanged(true);
      return;
    }
    try {
      await this.deps.reauthenticateWithPassword(uid, password);
    } catch (error) {
      if (isSessionChangedError(error)) {
        this.abortSessionChanged(true);
        return;
      }
      this.setState({
        status: "requiresReauthentication",
        message: errorMessage(
          error,
          "Re-authentication failed. Check your password and try again.",
        ),
        provider: null,
      });
      return;
    }
    this.reauthAttempted = true;
    await this.deleteIdentityStep();
  }

  /**
   * Re-authenticate with a social provider (Google or Apple) and
   * resume at the identity step. Only valid in the
   * `requiresReauthentication` state that names a provider. The same
   * guarantees as the password path apply: single-flight, UID
   * binding before and after, and cancellation of the provider sheet
   * simply returns to the prompt with the resumable state intact.
   */
  async reauthenticateWithProviderAndResume(
    provider: DeletionReauthProvider,
  ): Promise<void> {
    if (
      this.inFlight ||
      this.busy ||
      this.state.status !== "requiresReauthentication" ||
      this.state.provider !== provider
    )
      return;
    this.inFlight = true;
    try {
      await this.runReauthenticateWithProvider(provider);
    } finally {
      this.inFlight = false;
    }
  }

  private async runReauthenticateWithProvider(
    provider: DeletionReauthProvider,
  ): Promise<void> {
    const uid = this.uid;
    if (!uid || !this.deps.reauthenticateWithProvider) return;
    // UID binding: never re-authenticate a different (or signed-out)
    // session than the one that initiated the deletion.
    if (!this.sessionMatches(uid)) {
      this.abortSessionChanged(true);
      return;
    }
    try {
      await this.deps.reauthenticateWithProvider(uid, provider);
    } catch (error) {
      if (isSessionChangedError(error)) {
        this.abortSessionChanged(true);
        return;
      }
      if (errorCode(error) === PROVIDER_CANCELLED_CODE) {
        // The user backed out of the provider sheet: nothing was
        // attempted against the identity, the backend step stays
        // complete, and the prompt simply re-renders.
        this.setState({
          status: "requiresReauthentication",
          message: null,
          provider,
        });
        return;
      }
      this.setState({
        status: "requiresReauthentication",
        message: errorMessage(
          error,
          "Re-authentication did not finish. Please try again.",
        ),
        provider,
      });
      return;
    }
    // The provider flow could have resolved against a session that
    // changed underneath it; verify before the destructive step.
    if (!this.sessionMatches(uid)) {
      this.abortSessionChanged(true);
      return;
    }
    this.reauthAttempted = true;
    await this.deleteIdentityStep();
  }

  private async deleteIdentityStep(): Promise<void> {
    const uid = this.uid;
    if (!uid) return;
    // UID binding: verify the live session immediately before the
    // destructive identity call, whoever entered this step (fresh
    // flow, stage resume, retry, or post-re-authentication).
    if (!this.sessionMatches(uid)) {
      this.abortSessionChanged(this.backendCompletedUid === uid);
      return;
    }
    this.setState({ status: "deletingIdentity" });
    try {
      await this.deps.deleteFirebaseUser(uid);
    } catch (error) {
      if (isSessionChangedError(error)) {
        this.abortSessionChanged(true);
        return;
      }
      if (errorCode(error) === REQUIRES_RECENT_LOGIN) {
        // The session could have changed during the delete attempt;
        // verify again before consulting providers or asking for a
        // password.
        if (!this.sessionMatches(uid)) {
          this.abortSessionChanged(true);
          return;
        }
        if (this.reauthAttempted) {
          // Already re-authenticated once and Firebase still refuses:
          // do not loop. Terminal, with guidance.
          this.setState({ status: "failed", message: SUPPORT_GUIDANCE });
        } else if (this.deps.hasPasswordProvider(uid)) {
          this.setState({
            status: "requiresReauthentication",
            message: null,
            provider: null,
          });
        } else {
          // No email/password credential: a social-provider account
          // re-authenticates with its provider instead (finding 3),
          // when the wiring supports it. Only an account with NO
          // re-authentication path at all ends terminally here.
          const provider = this.deps.reauthProvider?.(uid) ?? null;
          if (provider && this.deps.reauthenticateWithProvider) {
            this.setState({
              status: "requiresReauthentication",
              message: null,
              provider,
            });
          } else {
            this.setState({ status: "failed", message: SUPPORT_GUIDANCE });
          }
        }
        return;
      }
      this.setState({
        status: "partialFailure",
        stagePersisted: this.stagePersisted,
        message:
          "Your account data has been deleted, but removing your sign-in failed. " +
          "You are still signed in; retry to finish deleting your account." +
          (this.stagePersisted
            ? ""
            : " Note: the app could not save its progress on this device, so please finish now — " +
              "if you close the app first, deletion may not resume automatically and support may need to help."),
      });
      return;
    }
    await this.deps.stageStore.clear().catch(() => undefined);
    this.setState({ status: "complete" });
  }

  /** Return to idle (e.g. the user backed out of the confirm UI). */
  reset(): void {
    // Refused while a run is in flight, not only in a busy state: a
    // run in its stage-read window has not entered a busy state yet,
    // and resetting under it would orphan the run (it would still
    // reach the backend step with no UI state owning it).
    if (this.busy || this.inFlight) return;
    this.uid = null;
    this.reauthAttempted = false;
    // `backendCompletedUid` and `stagePersisted` are facts about the
    // world, not UI state: forgetting them could only cause a harmful
    // re-run of the non-idempotent backend step, so they survive a
    // reset.
    this.setState({ status: "idle" });
  }
}
