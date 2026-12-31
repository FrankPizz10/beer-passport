import React, {
  ReactNode,
  createContext,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  useContext,
} from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import {
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  getAuthInstance,
  getFirebaseInitFailure,
  onFirebaseAuthStateChanged,
  retryFirebaseInitialization,
} from "../auth/firebase";
import { checkServerConnected } from "../api/legacyRequests";
import { api } from "../api/index";
import { z } from "zod";
import { userProfileSchema } from "../api/schemas/user";
import {
  initialSessionState,
  sessionReducer,
  type SessionState,
} from "./session";
import {
  ProfileLoader,
  translateProfileFetchError,
  type ProfileState,
} from "./profile";
import { providerSignInFlow } from "./providersClient";
import type { LinkOutcome } from "./providers";
import { monitoring } from "../monitoring/index";
import { config } from "../Constants/env";
import { ButtonColor, TitleColor } from "../theme/colors";
import { useTheme } from "../theme/ThemeProvider";

export interface UserExists {
  exists: boolean;
  type: "email" | "username";
}

export const checkUserExists = async (
  email: string,
  username: string,
): Promise<UserExists> => {
  const result = await api.post("/userexists/", {
    auth: false,
    body: { email, user_name: username },
    schema: z.object({
      exists: z.boolean(),
      type: z.enum(["email", "user_name"]).optional(),
    }),
  });
  return {
    exists: result.exists,
    type: result.type === "email" ? "email" : "username",
  };
};

interface AuthContextType {
  /**
   * The explicit session state (P0.4). This is the source of truth for
   * authentication: `initializing`, `signedOut`, `signedIn`, or
   * `recoverableFailure`. Consumers must not infer session state from
   * profile/backend data — a failed profile load never changes it.
   */
  session: SessionState;
  /**
   * The signed-in Firebase user, derived from the session (null unless
   * the session is `signedIn`). Kept for the existing consumers; new
   * code should read `session`.
   */
  user: FirebaseUser | null;
  /**
   * The backend profile, loaded separately from authentication. Its
   * failure is a retryable profile state, never a sign-out.
   */
  profile: ProfileState;
  /** Re-run the profile load for the current identity after an error. */
  retryProfile: () => void;
  /**
   * Force a fresh profile load for the current identity, even when a
   * result already exists. Used after profile creation, where any
   * earlier answer (above all `missing`) is known-stale.
   */
  refreshProfile: () => void;
  /**
   * The outcome of the most recent provider account-link completion
   * (P0.9 review finding 2), as a user-facing message. Link
   * completion is driven HERE, at the provider level, because
   * sign-in triggers auth-state navigation that can unmount the
   * login screen while a link is still in flight; the message is
   * rendered in a banner above the navigation tree so it reaches
   * the user on whatever screen they land on. Null when there is
   * nothing to report.
   */
  linkNotice: string | null;
  /** Dismiss the link-outcome banner. */
  dismissLinkNotice: () => void;
  /** Retry Firebase initialization from `recoverableFailure`. */
  retrySession: () => void;
  serverConnected: boolean;
  setServerConnected: (connected: boolean) => void;
  createUser: FirebaseUser | null;
  setCreateUser: (user: FirebaseUser | null) => void;
  userExists: UserExists;
  setUserExists: (exists: UserExists) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuthContext(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuthContext must be used within an AuthProvider.");
  }
  return context;
}

interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Fetch the backend profile for `uid` through the typed API client.
 * Any failure (outage, 5xx, offline) rejects, and the ProfileLoader
 * turns that into its retryable error state; the session is untouched.
 * A 404 is translated to `ProfileNotFoundError` (P0.9): "no profile
 * row yet" is a distinct, recoverable state (interrupted sign-up,
 * first social sign-in), not a load failure.
 */
async function fetchProfile(uid: string) {
  let row;
  try {
    row = await api.get("/api/userbyuid", {
      schema: userProfileSchema,
    });
  } catch (error) {
    // The server's contract (P0.9 review finding 1) makes this
    // translation exact: 404 means the verified identity has no
    // profile row yet (`missing`); a 401 for a genuinely invalid
    // token arrives as the client's `authentication` kind and stays
    // an ordinary retryable failure — it is never a `missing`.
    throw translateProfileFetchError(error);
  }
  if (row.uid !== uid) {
    throw new Error("Profile response did not match the signed-in user.");
  }
  return row;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const { colors } = useTheme();
  const [session, dispatchSession] = useReducer(
    sessionReducer,
    initialSessionState,
  );
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<ProfileState>({ status: "idle" });
  const [serverConnected, setServerConnected] = useState(false);
  const [createUser, setCreateUser] = useState<FirebaseUser | null>(null);
  const [userExists, setUserExists] = useState<UserExists>({} as UserExists);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  const currentUidRef = useRef<string | null>(null);
  const profileLoaderRef = useRef<ProfileLoader | null>(null);
  if (profileLoaderRef.current === null) {
    profileLoaderRef.current = new ProfileLoader(fetchProfile);
  }
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const simulatorAuthStartedRef = useRef(false);
  const simulatorLoginStartedRef = useRef(false);
  const simulatorAuthBusyRef = useRef(false);

  // P0.6: a Firebase initialization failure (the session's
  // recoverableFailure state) is an operational event — it means this
  // binary could not start its identity layer at all. Reported once
  // per entry into the state, with no message content: the failure
  // text can carry configuration detail, and the state itself is the
  // signal. Profile/API failures are NOT reported here; they are
  // retryable UI states (and API failures already flow through the
  // API client's monitoring hook with their own classification).
  const initFailureReportedRef = useRef(false);
  useEffect(() => {
    if (session.status === "recoverableFailure") {
      if (!initFailureReportedRef.current) {
        initFailureReportedRef.current = true;
        monitoring.reportError(
          Object.assign(new Error("Firebase Auth initialization failed."), {
            name: "AuthInitializationFailure",
          }),
          { area: "auth" },
        );
      }
    } else {
      initFailureReportedRef.current = false;
    }
  }, [session.status]);

  // Provider account-link completion is driven here (P0.9 review
  // finding 2). When a social sign-in found the email already had an
  // account, the pending credential waits in the provider flow; the
  // moment a session resolves as signed in, the flow attempts the
  // link (it verifies the signed-in account is the collision's
  // account before linking). Driving it from this provider — not
  // from the login screen — means the auth-state navigation that
  // sign-in triggers cannot lose the outcome: the result is stored
  // as `linkNotice` and rendered above the navigation tree, on
  // whatever screen the user lands on. The flow dedupes attempts
  // per pending link, so this effect re-firing is harmless.
  const sessionUid = session.status === "signedIn" ? session.uid : null;
  useEffect(() => {
    if (!sessionUid) return;
    if (!providerSignInFlow.getPendingLink()) return;
    let cancelled = false;
    providerSignInFlow
      .handleSessionSignedIn()
      .then((outcome) => {
        if (cancelled || !outcome) return;
        const message = linkNoticeMessage(outcome);
        if (message) setLinkNotice(message);
      })
      .catch(() => {
        // handleSessionSignedIn resolves typed outcomes and does not
        // throw by contract; a rejection here would be a wiring bug,
        // and the pending link remains for the next sign-in.
      });
    return () => {
      cancelled = true;
    };
  }, [sessionUid]);

  // The auth observer is attached exactly once for the provider's
  // lifetime. Its callback touches only stable setters, the session
  // reducer, and the profile loader — never changing state that the
  // effect depends on (the pre-P0.4 effect re-subscribed whenever
  // unrelated context state changed).
  const resolveAuthUser = useCallback((authUser: FirebaseUser | null) => {
    setFirebaseUser(authUser);
    currentUidRef.current = authUser?.uid ?? null;
    dispatchSession({
      type: "AUTH_STATE_RESOLVED",
      uid: authUser?.uid ?? null,
    });
    if (authUser) profileLoaderRef.current?.loadFor(authUser.uid);
    else profileLoaderRef.current?.reset();
  }, []);

  const subscribeToAuth = useCallback(() => {
    if (unsubscribeRef.current) return;
    const failure = getFirebaseInitFailure();
    if (failure) {
      dispatchSession({
        type: "INITIALIZATION_FAILED",
        message: failure.message,
      });
      return;
    }
    unsubscribeRef.current = onFirebaseAuthStateChanged((authUser) => {
      if (
        __DEV__ &&
        config.isDevelopment &&
        config.simulatorLogin &&
        !simulatorLoginStartedRef.current
      ) {
        simulatorLoginStartedRef.current = true;
        if (authUser) {
          const auth = getAuthInstance();
          if (auth) {
            void signOut(auth).catch(() => {
              dispatchSession({
                type: "INITIALIZATION_FAILED",
                message:
                  "Could not clear the previous simulator session. Retry login.",
              });
            });
            return;
          }
        }
      }
      const testAccount =
        __DEV__ && config.isDevelopment && config.simulatorTestMode
          ? config.simulatorTestAccount
          : undefined;
      if (testAccount) {
        const email = `${testAccount}@beerpassport.test`;
        if (simulatorAuthBusyRef.current) return;
        // Always perform an explicit emulator sign-in. A persisted session can
        // have a valid-looking email but an ID token issued before the seeded
        // backend mapping was created (or before the emulator was reseeded).
        // Reusing it also lets UID-scoped queries start before test auth is
        // established.
        if (!simulatorAuthStartedRef.current) {
          simulatorAuthStartedRef.current = true;
          simulatorAuthBusyRef.current = true;
          const auth = getAuthInstance();
          void (async () => {
            try {
              if (auth?.currentUser) await signOut(auth);
              if (!auth) throw new Error("Firebase Auth is unavailable.");
              const credential = await signInWithEmailAndPassword(
                auth,
                email,
                "LocalBeerPassport123!",
              );
              simulatorAuthBusyRef.current = false;
              resolveAuthUser(credential.user);
            } catch {
              simulatorAuthBusyRef.current = false;
              dispatchSession({
                type: "INITIALIZATION_FAILED",
                message:
                  "Local simulator sign-in failed. Check the Auth Emulator and seeded account.",
              });
            }
          })();
          return;
        }
        simulatorAuthStartedRef.current = true;
      }
      resolveAuthUser(authUser);
    });
  }, [resolveAuthUser]);

  useEffect(() => {
    const loader = profileLoaderRef.current;
    const unsubscribeProfile = loader?.subscribe(setProfile);
    subscribeToAuth();
    return () => {
      unsubscribeProfile?.();
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
    };
  }, [subscribeToAuth]);

  // Server reachability is a display concern for the auth screens
  // (they warn before attempting sign-in); it is probed independently
  // of the auth observer and NEVER gates identity (pre-P0.4, a backend
  // outage silently discarded the Firebase session).
  useEffect(() => {
    let cancelled = false;
    checkServerConnected().then((connected) => {
      if (!cancelled) setServerConnected(connected);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const retrySession = useCallback(() => {
    dispatchSession({ type: "RETRY_INITIALIZATION" });
    if (retryFirebaseInitialization()) {
      subscribeToAuth();
    } else {
      const failure = getFirebaseInitFailure();
      dispatchSession({
        type: "INITIALIZATION_FAILED",
        message: failure?.message ?? "Sign-in is still unavailable.",
      });
    }
  }, [subscribeToAuth]);

  const retryProfile = useCallback(() => {
    profileLoaderRef.current?.retry();
  }, []);

  const refreshProfile = useCallback(() => {
    const uid = currentUidRef.current;
    if (uid) profileLoaderRef.current?.refreshFor(uid);
  }, []);

  const dismissLinkNotice = useCallback(() => {
    setLinkNotice(null);
    providerSignInFlow.clearLastLinkOutcome();
  }, []);

  if (session.status === "recoverableFailure") {
    // Startup failure is surfaced, not suppressed: a plain recovery
    // screen with a retry, in place of the app, until Firebase Auth
    // initializes. (The version gate above this provider fails open
    // for policy problems; an auth initialization failure is the one
    // startup failure the app cannot proceed without.)
    return (
      <View style={styles.failureContainer}>
        <Text style={styles.failureTitle} maxFontSizeMultiplier={1.2}>
          Sign-in unavailable
        </Text>
        <Text style={styles.failureMessage} maxFontSizeMultiplier={1.2}>
          {session.message}
        </Text>
        <TouchableOpacity style={styles.retryButton} onPress={retrySession}>
          <Text style={styles.retryButtonText} maxFontSizeMultiplier={1.2}>
            Retry
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session.status === "signedIn" ? firebaseUser : null,
        profile,
        retryProfile,
        refreshProfile,
        linkNotice,
        dismissLinkNotice,
        retrySession,
        serverConnected,
        setServerConnected,
        createUser,
        setCreateUser,
        userExists,
        setUserExists,
      }}
    >
      {linkNotice !== null && (
        <View
          style={[
            styles.linkNoticeBar,
            { backgroundColor: colors.surfaceInverse },
          ]}
          accessibilityRole="alert"
        >
          <Text
            style={[styles.linkNoticeText, { color: colors.textInverse }]}
            maxFontSizeMultiplier={1.2}
          >
            {linkNotice}
          </Text>
          <TouchableOpacity
            onPress={dismissLinkNotice}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
          >
            <Text
              style={[styles.linkNoticeDismiss, { color: colors.textInverse }]}
              maxFontSizeMultiplier={1.2}
            >
              Dismiss
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {__DEV__ &&
      config.isDevelopment &&
      config.simulatorTestMode &&
      config.simulatorTestAccount ? (
        profile.status === "loaded" && profile.uid === sessionUid ? (
          children
        ) : (
          <View style={styles.failureContainer} testID="simulator-test-waiting">
            <Text style={styles.failureTitle} maxFontSizeMultiplier={1.2}>
              Preparing local test account
            </Text>
            <Text style={styles.failureMessage} maxFontSizeMultiplier={1.2}>
              {profile.status === "error"
                ? "Authenticated backend access failed. Check the local API, seeded account mapping, and simulator logs."
                : profile.status === "missing"
                  ? "The local test account has no backend profile. Seed the local API database, then retry."
                  : "Waiting for authenticated backend access…"}
            </Text>
            {profile.status === "error" && (
              <TouchableOpacity
                style={styles.retryButton}
                onPress={retryProfile}
              >
                <Text
                  style={styles.retryButtonText}
                  maxFontSizeMultiplier={1.2}
                >
                  Retry
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

/**
 * The user-facing sentence for a link outcome, or null when the
 * outcome needs no announcement (`noPendingLink`, `notSignedIn` —
 * the latter simply means the trigger fired before the recovery
 * sign-in the flow is waiting for).
 */
function linkNoticeMessage(outcome: LinkOutcome): string | null {
  switch (outcome.status) {
    case "linked":
      return `Your ${outcome.provider === "google.com" ? "Google" : "Apple"} sign-in is now linked to this account.`;
    case "alreadyResolved":
    case "wrongAccount":
    case "error":
      return outcome.message;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  failureContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "white",
  },
  failureTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: TitleColor,
    marginBottom: 12,
    textAlign: "center",
  },
  failureMessage: {
    fontSize: 16,
    color: "black",
    marginBottom: 24,
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: ButtonColor,
    height: 50,
    width: 200,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  retryButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
  },
  linkNoticeBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  linkNoticeText: {
    fontSize: 13,
    flex: 1,
    paddingRight: 12,
  },
  linkNoticeDismiss: {
    fontSize: 13,
    fontWeight: "bold",
  },
});

export default AuthContext;
