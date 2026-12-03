/**
 * Application-root TanStack Query provider (P0.3).
 *
 * Creates the single QueryClient, installs the React Native lifecycle
 * wiring (`api/lifecycle.ts`) and the per-user cache isolation
 * (`api/cacheIsolation.ts`, driven by Firebase auth state), and provides
 * the client to the tree. Mounted once in `App.tsx`, outside the existing
 * providers; it changes no screens or navigation.
 */
import React, { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../Models/firebase";
import { createQueryClient } from "./queryClient";
import { setupQueryLifecycle } from "./lifecycle";
import { createAuthCacheHandler } from "./cacheIsolation";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => createQueryClient());

  useEffect(() => {
    const teardownLifecycle = setupQueryLifecycle();
    const cacheHandler = createAuthCacheHandler(queryClient);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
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
