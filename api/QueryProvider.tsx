/**
 * Application-root TanStack Query provider (P0.3).
 *
 * Creates the single QueryClient, installs the React Native lifecycle
 * wiring (`api/lifecycle.ts`) and the per-user cache isolation
 * (`api/cacheIsolation.ts`, driven by Firebase auth state), and provides
 * the client to the tree. Mounted once in `App.tsx`, outside the existing
 * providers; it changes no screens or navigation.
 *
 * P0.4: the auth subscription goes through
 * `onFirebaseAuthStateChanged` (`Models/firebase.tsx`) instead of a raw
 * `onAuthStateChanged(auth, …)`. The isolation handler consumes bare
 * UID transitions, which is exactly what the explicit session model
 * (`auth/session.ts`) produces — the handler's semantics are unchanged
 * (first sighting records; any later identity change cancels and
 * clears). The initialization-aware subscription additionally means a
 * Firebase init failure cannot crash this provider, and if init is
 * later recovered the isolation wiring attaches with everything else.
 * Unrelated session-adjacent transitions (profile load/retry, token
 * refresh) produce no UID change and therefore never clear the cache.
 */
import React, { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { onFirebaseAuthStateChanged } from "../Models/firebase";
import { monitoring } from "../monitoring/index";
import { createQueryClient } from "./queryClient";
import { setupQueryLifecycle } from "./lifecycle";
import { createAuthCacheHandler } from "./cacheIsolation";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() =>
    createQueryClient({
      // P0.6: failures that survive the retry policy are final; the
      // monitoring layer classifies them and reports the operational
      // ones (see monitoring/classify.ts).
      onFinalFailure: (error, source) => {
        monitoring.reportApiError(error, { finalAttempt: true, source });
      },
    }),
  );

  useEffect(() => {
    const teardownLifecycle = setupQueryLifecycle();
    const cacheHandler = createAuthCacheHandler(queryClient);
    const unsubscribeAuth = onFirebaseAuthStateChanged((user) => {
      cacheHandler.handleAuthChange(user?.uid ?? null);
    });
    return () => {
      unsubscribeAuth();
      teardownLifecycle();
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
