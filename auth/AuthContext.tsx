import React, {
  ReactNode,
  createContext,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { User as FirebaseUser } from "firebase/auth";
import {
  getFirebaseInitFailure,
  onFirebaseAuthStateChanged,
  retryFirebaseInitialization,
} from "../auth/firebase";
import { checkServerConnected } from "../api/legacyRequests";
import { api, isApiErrorKind } from "../api/index";
import { userProfileSchema } from "../api/schemas/user";
import {
  initialSessionState,
  sessionReducer,
  type SessionState,
} from "./session";
import {
  ProfileLoader,
  ProfileNotFoundError,
  type ProfileState,
} from "./profile";
import { monitoring } from "../monitoring/index";
import { config } from "../Constants/env";
import { ButtonColor, TitleColor } from "../theme/colors";

export interface UserExists {
  exists: boolean;
  type: "email" | "username";
}

export const checkUserExists = async (
  email: string,
  username: string,
): Promise<UserExists> => {
  const userExistsURL = `${config.apiUrl}/userexists/`;
  const userExists = await fetch(userExistsURL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      user_name: username,
    }),
  });
  const existsRes = await userExists.json();
  return existsRes;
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
    if (isApiErrorKind(error, "notFound")) {
      throw new ProfileNotFoundError();
    }
    throw error;
  }
  if (row.uid !== uid) {
    throw new Error("Profile response did not match the signed-in user.");
  }
  return row;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [session, dispatchSession] = useReducer(
    sessionReducer,
    initialSessionState,
  );
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<ProfileState>({ status: "idle" });
  const [serverConnected, setServerConnected] = useState(false);
  const [createUser, setCreateUser] = useState<FirebaseUser | null>(null);
  const [userExists, setUserExists] = useState<UserExists>({} as UserExists);

  const profileLoaderRef = useRef<ProfileLoader | null>(null);
  if (profileLoaderRef.current === null) {
    profileLoaderRef.current = new ProfileLoader(fetchProfile);
  }
  const unsubscribeRef = useRef<(() => void) | null>(null);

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

  // The auth observer is attached exactly once for the provider's
  // lifetime. Its callback touches only stable setters, the session
  // reducer, and the profile loader — never changing state that the
  // effect depends on (the pre-P0.4 effect re-subscribed whenever
  // unrelated context state changed).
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
      setFirebaseUser(authUser);
      dispatchSession({
        type: "AUTH_STATE_RESOLVED",
        uid: authUser?.uid ?? null,
      });
      // Profile loading is a separate concern layered on the session:
      // it starts when an identity exists and resets when it goes
      // away, but its outcome never feeds back into the session.
      if (authUser) {
        profileLoaderRef.current?.loadFor(authUser.uid);
      } else {
        profileLoaderRef.current?.reset();
      }
    });
  }, []);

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
        retrySession,
        serverConnected,
        setServerConnected,
        createUser,
        setCreateUser,
        userExists,
        setUserExists,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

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
});

export default AuthContext;
