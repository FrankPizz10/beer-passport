/**
 * Firebase-backed auth adapter for the API client (P0.3).
 *
 * This is the ONLY place the data layer touches Firebase Auth for API
 * purposes. Identity/session state itself stays where it already lives
 * (Firebase Auth + `Controllers/AuthContext.tsx`); this adapter merely
 * answers "what is the current ID token / UID" for the client and the
 * query-key scoping. The full authentication remediation is P0.4.
 */
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../Models/firebase";
import type { AuthTokenProvider } from "./types";

export const firebaseAuthTokenProvider: AuthTokenProvider = {
  async getIdToken(forceRefresh = false) {
    const user = auth.currentUser;
    if (!user) return null;
    return user.getIdToken(forceRefresh);
  },
  getCurrentUserId() {
    return auth.currentUser?.uid ?? null;
  },
};

/**
 * The current Firebase UID as React state (`null` when signed out).
 * Domain hooks use it to scope user-specific query keys to the signed-in
 * identity and to disable authenticated queries when there is no session.
 */
export function useAuthUid(): string | null {
  const [uid, setUid] = useState<string | null>(
    () => auth.currentUser?.uid ?? null,
  );
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUid(user?.uid ?? null);
    });
    return unsubscribe;
  }, []);
  return uid;
}
