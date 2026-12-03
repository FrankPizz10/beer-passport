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
 * - re-authentication uses the existing email/password credential
 *   provider only (no new auth methods are introduced);
 * - the completed-step marker is persisted in AsyncStorage, keyed by
 *   nothing user-derived beyond the flow itself, so an app restart
 *   between the two steps resumes at the identity step.
 *
 * This module is only ever invoked from the delete-account UI after an
 * explicit user confirmation. Tests exercise the flow class against
 * mocks (`scripts/test-auth.mjs`); nothing here runs at import time.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import { getAuthInstance } from "../Models/firebase";
import { api } from "../api/index";
import { deletedUserSchema } from "../api/schemas/user";
import {
  AccountDeletionFlow,
  type AccountDeletionDeps,
  type DeletionStageStore,
} from "./deletion";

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

function currentFirebaseUser() {
  const user = getAuthInstance()?.currentUser ?? null;
  if (!user) {
    throw Object.assign(new Error("No signed-in user to delete."), {
      code: "auth/no-current-user",
    });
  }
  return user;
}

export const accountDeletionDeps: AccountDeletionDeps = {
  async deleteBackendAccount() {
    const deleted = await api.delete("/api/users/", {
      schema: deletedUserSchema,
    });
    return { uid: deleted.uid };
  },
  async deleteFirebaseUser() {
    await currentFirebaseUser().delete();
  },
  async reauthenticateWithPassword(password: string) {
    const user = currentFirebaseUser();
    if (!user.email) {
      throw Object.assign(
        new Error("This account has no email address to re-authenticate with."),
        { code: "auth/missing-email" },
      );
    }
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
  },
  hasPasswordProvider() {
    const user = getAuthInstance()?.currentUser ?? null;
    return (
      user?.providerData.some((p) => p.providerId === "password") ?? false
    );
  },
  stageStore,
};

/** Create a deletion flow bound to the real app dependencies. */
export function createAccountDeletionFlow(
  onChange?: (state: import("./deletion").DeletionState) => void,
): AccountDeletionFlow {
  const flow = new AccountDeletionFlow(accountDeletionDeps);
  if (onChange) {
    flow.subscribe(onChange);
  }
  return flow;
}
