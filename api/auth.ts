/**
 * Firebase-backed auth adapter for the API client (P0.3).
 *
 * This is the ONLY place the data layer touches Firebase Auth for API
 * purposes. Identity/session state itself lives in Firebase Auth plus
 * the explicit session model (`auth/session.ts`, surfaced by
 * `Controllers/AuthContext.tsx`); this adapter merely answers "what is
 * the current ID token / UID" for the client and the query-key
 * scoping.
 *
 * P0.4: the adapter reads the Auth instance through
 * `getAuthInstance()` and subscribes through
 * `onFirebaseAuthStateChanged`, so a Firebase initialization failure
 * degrades to "no token" (the client raises its typed `authentication`
 * error before any request) instead of dereferencing an undefined
 * `auth`. Token expiry is handled by the client: on a 401 it asks this
 * provider for a force-refreshed token exactly once (see
 * `api/client.ts`); a refresh failure surfaces as a typed error and
 * never signs the user out — the session belongs to Firebase, not to
 * the API layer.
 */
import { useEffect, useState } from "react";
import {
  getAuthInstance,
  onFirebaseAuthStateChanged,
} from "../Models/firebase";
import type { AuthTokenProvider } from "./types";

export const firebaseAuthTokenProvider: AuthTokenProvider = {
  async getIdToken(forceRefresh = false) {
    const user = getAuthInstance()?.currentUser;
    if (!user) return null;
    return user.getIdToken(forceRefresh);
  },
  getCurrentUserId() {
    return getAuthInstance()?.currentUser?.uid ?? null;
  },
};

/**
 * The current Firebase UID as React state (`null` when signed out).
 * Domain hooks use it to scope user-specific query keys to the signed-in
 * identity and to disable authenticated queries when there is no session.
 */
export function useAuthUid(): string | null {
  const [uid, setUid] = useState<string | null>(
    () => getAuthInstance()?.currentUser?.uid ?? null,
  );
  useEffect(() => {
    const unsubscribe = onFirebaseAuthStateChanged((user) => {
      setUid(user?.uid ?? null);
    });
    return unsubscribe;
  }, []);
  return uid;
}
