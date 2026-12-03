// Import the functions you need from the SDKs you need
import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import {
  initializeAuth,
  getReactNativePersistence,
  Auth,
  getAuth,
  connectAuthEmulator,
  onAuthStateChanged,
  type User as FirebaseUser,
} from "firebase/auth";
// import { getFirestore } from "firebase/firestore";
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries
import { config } from "../Constants/env";
import { getAnalytics, isSupported } from "firebase/analytics";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = config.firebase;

/**
 * Deterministic Firebase initialization (P0.4).
 *
 * Initialization runs exactly once, here, at module load, and its outcome
 * is recorded — never swallowed. Callers observe the outcome through
 * `getFirebaseInitFailure()` / `getAuthInstance()` instead of assuming
 * `auth` exists:
 *
 * - Success: `auth` is assigned and `getFirebaseInitFailure()` is null.
 * - Failure (bad config, native-module problem, persistence setup
 *   failure): the error is stored and surfaced by the session layer as
 *   an explicit `recoverableFailure` state with a retry
 *   (`Controllers/AuthContext.tsx`). Nothing in this module logs the
 *   error and moves on with a silently-undefined `auth`.
 */

export interface FirebaseInitFailure {
  /** User-safe summary; never contains config values or credentials. */
  message: string;
  /** The original error, for diagnostics in development tooling only. */
  cause: unknown;
}

const INIT_FAILURE_MESSAGE =
  "The app could not connect to its sign-in service. Check your connection and try again.";

export let app: FirebaseApp | undefined;
/**
 * The Auth instance. Assigned during the one-time initialization below;
 * when initialization failed it stays undefined at runtime and
 * `getFirebaseInitFailure()` explains why. New code should prefer
 * `getAuthInstance()` / `onFirebaseAuthStateChanged()`; this binding is
 * kept for the existing import surface.
 */
export let auth: Auth;

let initFailure: FirebaseInitFailure | null = null;
let initAttempted = false;

type AuthStateCallback = (user: FirebaseUser | null) => void;

interface PendingAuthListener {
  cancelled: boolean;
  attach: () => void;
}

const pendingAuthListeners = new Set<PendingAuthListener>();

function runInitialization(): boolean {
  try {
    let appInstance: FirebaseApp;
    let authInstance: Auth;
    if (!getApps().length) {
      appInstance = initializeApp(firebaseConfig);
      authInstance = initializeAuth(appInstance, {
        persistence: getReactNativePersistence(ReactNativeAsyncStorage),
      });
    } else {
      appInstance = getApp();
      try {
        authInstance = getAuth(appInstance);
      } catch {
        // The app exists but Auth was never initialized for it (the
        // first attempt failed between the two steps). Initialize Auth
        // properly so AsyncStorage persistence applies.
        authInstance = initializeAuth(appInstance, {
          persistence: getReactNativePersistence(ReactNativeAsyncStorage),
        });
      }
    }

    // Connect to Auth Emulator (development only; a misconfigured
    // emulator URL is an initialization failure, surfaced like any other).
    if (config.isDevelopment && config.firebaseEmulatorUrl) {
      connectAuthEmulator(authInstance, config.firebaseEmulatorUrl);
    }

    app = appInstance;
    auth = authInstance;
    initFailure = null;
    return true;
  } catch (error) {
    initFailure = { message: INIT_FAILURE_MESSAGE, cause: error };
    return false;
  }
}

function flushPendingAuthListeners(): void {
  for (const listener of [...pendingAuthListeners]) {
    pendingAuthListeners.delete(listener);
    if (!listener.cancelled) {
      listener.attach();
    }
  }
}

function initializeFirebaseOnce(): void {
  if (initAttempted) return;
  initAttempted = true;
  runInitialization();
}

initializeFirebaseOnce();

/**
 * The recorded initialization failure, or null when Firebase is ready.
 * The session layer turns a non-null value into its `recoverableFailure`
 * state; it is never a silent condition.
 */
export function getFirebaseInitFailure(): FirebaseInitFailure | null {
  return initFailure;
}

/** The Auth instance, or null when initialization failed. */
export function getAuthInstance(): Auth | null {
  return auth ?? null;
}

/**
 * Retry initialization after a failure (the recovery path behind the
 * session layer's `recoverableFailure` state). Returns true when
 * Firebase is ready afterwards. On success, auth listeners that were
 * registered while initialization had failed are attached.
 */
export function retryFirebaseInitialization(): boolean {
  if (auth) return true;
  const ok = runInitialization();
  if (ok) {
    flushPendingAuthListeners();
  }
  return ok;
}

/**
 * Subscribe to Firebase auth state in an initialization-aware way.
 *
 * - When Firebase is ready, this is exactly `onAuthStateChanged`.
 * - When initialization previously failed, the subscription is queued
 *   and attached automatically if a later
 *   `retryFirebaseInitialization()` succeeds, so consumers (the query
 *   cache-isolation wiring, `useAuthUid`) recover together with the
 *   session instead of staying permanently detached.
 *
 * The returned unsubscribe works in both phases.
 */
export function onFirebaseAuthStateChanged(
  callback: AuthStateCallback,
): () => void {
  if (auth) {
    return onAuthStateChanged(auth, callback);
  }
  let realUnsubscribe: (() => void) | null = null;
  const listener: PendingAuthListener = {
    cancelled: false,
    attach: () => {
      if (auth) {
        realUnsubscribe = onAuthStateChanged(auth, callback);
      }
    },
  };
  pendingAuthListeners.add(listener);
  return () => {
    listener.cancelled = true;
    pendingAuthListeners.delete(listener);
    realUnsubscribe?.();
  };
}

// Initalize Firebase Firestore
// export const db = getFirestore(app);

// Initialize Google Analytics. Analytics is non-critical and never part
// of the auth initialization outcome; it resolves to null when
// unsupported or when Firebase itself failed to initialize.
export const analytics = app
  ? isSupported()
      .then((yes) => (yes ? getAnalytics(app) : null))
      .catch(() => null)
  : Promise.resolve(null);
