/**
 * App wiring for the account deletion flow (P0.4).
 *
 * `AccountDeletionFlow` (`auth/deletion.ts`) is pure orchestration with
 * injected dependencies; this module supplies the real ones:
 *
 * - the backend step goes through the typed API client (P0.3) —
 *   `DELETE /api/users/` with the response validated against
 *   `deletedUserSchema` — never a raw fetch;
 * - the identity step uses the current Firebase user;
 * - re-authentication uses the email/password credential when the
 *   account has one, and otherwise a fresh credential from the
 *   account's social provider, obtained through the provider
 *   adapters (`auth/providersClient.ts`) and applied with
 *   `reauthenticateWithCredential` — Firebase itself refuses a
 *   credential belonging to a different account
 *   (`auth/user-mismatch`), and the wiring re-verifies the UID
 *   before and after;
 * - the completed-step marker is persisted in AsyncStorage, keyed by
 *   nothing user-derived beyond the flow itself, so an app restart
 *   between the two steps resumes at the identity step.
 *
 * UID binding: the flow passes the UID that initiated the deletion
 * (`expectedUid`) to every dependency, and each implementation here
 * re-verifies it against the live Firebase session at the point of
 * the operation before doing anything destructive. That matters most
 * for the backend step: the API client attaches the CURRENT user's ID
 * token, so if the session changed to a different account after the
 * flow's own check, an unguarded call would delete the wrong
 * account's row. A failed check throws `auth/session-changed`, which
 * the flow maps to its `abortedSessionChanged` state.
 *
 * This module is only ever invoked from the delete-account UI after an
 * explicit user confirmation. Tests exercise the flow class against
 * mocks (`scripts/test-auth.mjs`); nothing here runs at import time.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  type User,
} from "firebase/auth";
import { getAuthInstance } from "../auth/firebase";
import { monitoring } from "../monitoring/index";
import { api } from "../api/index";
import { deletedUserSchema } from "../api/schemas/user";
import {
  AccountDeletionFlow,
  SESSION_CHANGED_CODE,
  type AccountDeletionDeps,
  type DeletionReauthProvider,
  type DeletionStageStore,
} from "./deletion";
import { obtainFreshProviderCredential } from "./providersClient";

const STAGE_KEY = "@beerpassport/account-deletion-stage-v1";

const stageStore: DeletionStageStore = {
  async getBackendDeletedUid() {
    return AsyncStorage.getItem(STAGE_KEY);
  },
  async setBackendDeletedUid(uid: string) {
    await AsyncStorage.setItem(STAGE_KEY, uid);
  },
  async clear() {
    await AsyncStorage.removeItem(STAGE_KEY);
  },
};

function sessionChangedError(): Error {
  return Object.assign(
    new Error("The signed-in account changed during deletion."),
    { code: SESSION_CHANGED_CODE },
  );
}

/**
 * The live Firebase user, verified to be the user the deletion flow
 * is bound to. Throws `auth/session-changed` when signed out or when
 * a different account is active, so no destructive operation ever
 * runs under the wrong identity.
 */
function requireUserForUid(expectedUid: string): User {
  const user = getAuthInstance()?.currentUser ?? null;
  if (!user || user.uid !== expectedUid) {
    throw sessionChangedError();
  }
  return user;
}

export const accountDeletionDeps: AccountDeletionDeps = {
  getCurrentUid() {
    return getAuthInstance()?.currentUser?.uid ?? null;
  },
  async deleteBackendAccount(expectedUid: string) {
    // Verify immediately before issuing the call: the typed client
    // attaches the live session's token, so this is the last point
    // where a session change can be caught before the request targets
    // an account's row. (The flow additionally verifies the returned
    // row's UID against expectedUid.)
    requireUserForUid(expectedUid);
    const deleted = await api.delete("/api/users/", {
      schema: deletedUserSchema,
    });
    return { uid: deleted.uid };
  },
  async deleteFirebaseUser(expectedUid: string) {
    await requireUserForUid(expectedUid).delete();
  },
  async reauthenticateWithPassword(expectedUid: string, password: string) {
    const user = requireUserForUid(expectedUid);
    if (!user.email) {
      throw Object.assign(
        new Error("This account has no email address to re-authenticate with."),
        { code: "auth/missing-email" },
      );
    }
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
  },
  hasPasswordProvider(expectedUid: string) {
    const user = getAuthInstance()?.currentUser ?? null;
    if (!user || user.uid !== expectedUid) return false;
    return user.providerData.some((p) => p.providerId === "password");
  },
  reauthProvider(expectedUid: string): DeletionReauthProvider | null {
    const user = getAuthInstance()?.currentUser ?? null;
    if (!user || user.uid !== expectedUid) return null;
    const ids = user.providerData.map((p) => p.providerId);
    if (ids.includes("google.com")) return "google.com";
    if (ids.includes("apple.com")) return "apple.com";
    return null;
  },
  async reauthenticateWithProvider(
    expectedUid: string,
    provider: DeletionReauthProvider,
  ) {
    // Verify before opening the provider sheet: a session that
    // already changed should abort without user-facing provider UI.
    requireUserForUid(expectedUid);
    // Adapter errors propagate unchanged — notably
    // `provider/cancelled`, which the flow treats as a resumable
    // cancellation rather than a failure.
    const credential = await obtainFreshProviderCredential(provider);
    // The provider round-trip took time; verify again before the
    // credential is applied, then let Firebase enforce the binding:
    // reauthenticateWithCredential rejects with `auth/user-mismatch`
    // when the credential belongs to a different account.
    const liveUser = requireUserForUid(expectedUid);
    await reauthenticateWithCredential(liveUser, credential);
    if ((getAuthInstance()?.currentUser?.uid ?? null) !== expectedUid) {
      throw sessionChangedError();
    }
  },
  stageStore,
};

/**
 * Deletion states that are operational failures worth an error event
 * (P0.6): the ones where account data and identity have diverged, the
 * stage marker could not be persisted, the backend state is
 * ambiguous, the session changed mid-flow, or the flow failed
 * terminally. Expected states are deliberately absent:
 * `requiresReauthentication` is a normal Firebase requirement, and
 * `backendFailed` is a retryable failure whose underlying API error
 * already flows through the API client's own monitoring hook.
 */
const REPORTABLE_DELETION_STATES: ReadonlySet<string> = new Set([
  "partialFailure",
  "stagePersistenceFailed",
  "backendAmbiguous",
  "abortedSessionChanged",
  "failed",
]);

/** Create a deletion flow bound to the real app dependencies. */
export function createAccountDeletionFlow(
  onChange?: (state: import("./deletion").DeletionState) => void,
): AccountDeletionFlow {
  const flow = new AccountDeletionFlow(accountDeletionDeps);
  // P0.6 reporting: report each entry into a reportable state once.
  // Only the state name and the flow's own boolean flags are attached
  // — never the user-facing message text, a UID, or an email.
  let lastReportedStatus: string | null = null;
  flow.subscribe((state) => {
    if (REPORTABLE_DELETION_STATES.has(state.status)) {
      if (lastReportedStatus !== state.status) {
        lastReportedStatus = state.status;
        monitoring.reportError(
          Object.assign(
            new Error(`Account deletion reached the ${state.status} state.`),
            { name: "AccountDeletionFailure" },
          ),
          {
            area: "account-deletion",
            deletionState: state.status,
            stagePersisted:
              state.status === "partialFailure" ||
              state.status === "abortedSessionChanged"
                ? state.stagePersisted
                : undefined,
            backendDeleted:
              state.status === "abortedSessionChanged"
                ? state.backendDeleted
                : undefined,
          },
        );
      }
    } else if (state.status === "idle" || state.status === "complete") {
      lastReportedStatus = null;
    }
  });
  if (onChange) {
    flow.subscribe(onChange);
  }
  return flow;
}
