/**
 * App wiring for social provider sign-in (P0.9).
 *
 * `ProviderSignInFlow` (`auth/providers.ts`) is pure orchestration
 * with injected dependencies; this module supplies the real ones:
 *
 * - the native provider SDKs (`@react-native-google-signin/google-signin`,
 *   `expo-apple-authentication`), loaded by dynamic import at first
 *   use — mirroring the monitoring transport and the version gate's
 *   Remote Config adapter — so a binary built without the native
 *   modules, or any SDK failure, degrades to "provider unavailable"
 *   and never crashes or blocks the other sign-in methods;
 * - Firebase Auth credential exchange through the deterministic
 *   instance from `auth/firebase.tsx`;
 * - the nonce source (`expo-crypto`): a random raw nonce whose
 *   SHA-256 hash is what Apple receives;
 * - the profile check through the typed API client (P0.3).
 *
 * The pending credential from an `auth/account-exists-with-different-credential`
 * refusal is extracted here (`credentialFromError`) and retained in
 * this module only; the pure flow tracks the fact that a link is
 * pending, never the credential itself.
 *
 * Nothing in this module runs a provider flow at import time, and no
 * provider secret exists here: the Google web client ID is a public
 * identifier read from the validated config (`Constants/env.ts`), and
 * the iOS reversed client ID is read from `GoogleService-Info.plist`
 * by the Google config plugin at prebuild time — it is not in source.
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  GoogleAuthProvider,
  OAuthProvider,
  getAdditionalUserInfo,
  linkWithCredential,
  signInWithCredential,
  signOut as firebaseSignOut,
  type AuthCredential,
  type UserCredential,
} from "firebase/auth";
import { getAuthInstance } from "./firebase";
import {
  clearAppleConsent,
  loadAppleConsent,
  saveAppleConsent,
} from "./appleConsent";
import {
  ProviderSignInFlow,
  PROVIDER_CANCELLED_CODE,
  PROVIDER_FAILED_CODE,
  PROVIDER_IN_PROGRESS_CODE,
  PROVIDER_MISSING_CREDENTIAL_CODE,
  PROVIDER_UNAVAILABLE_CODE,
  type AppleProviderData,
  type GoogleProviderData,
  type ProviderIdentity,
  type ProviderSignInDeps,
} from "./providers";
import { api, isApiErrorKind } from "../api/index";
import { userProfileSchema } from "../api/schemas/user";
import { config } from "../Constants/env";

function codedError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

function errorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Google adapter
// ---------------------------------------------------------------------------

type GoogleSigninModule =
  typeof import("@react-native-google-signin/google-signin");

let googleModulePromise: Promise<GoogleSigninModule | null> | null = null;
let googleConfigured = false;

function loadGoogleModule(): Promise<GoogleSigninModule | null> {
  if (!googleModulePromise) {
    googleModulePromise = import("@react-native-google-signin/google-signin")
      .then((mod) => {
        if (config.googleWebClientId && !googleConfigured) {
          mod.GoogleSignin.configure({
            webClientId: config.googleWebClientId,
          });
          googleConfigured = true;
        }
        return mod;
      })
      .catch(() => null);
  }
  return googleModulePromise;
}

const googleAdapter: ProviderSignInDeps["google"] = {
  isConfigured() {
    return config.googleWebClientId !== undefined;
  },
  async signIn(): Promise<GoogleProviderData> {
    const mod = await loadGoogleModule();
    if (!mod) {
      throw codedError(
        PROVIDER_UNAVAILABLE_CODE,
        "The Google sign-in module is not available in this build.",
      );
    }
    try {
      if (Platform.OS === "android") {
        await mod.GoogleSignin.hasPlayServices({
          showPlayServicesUpdateDialog: true,
        });
      }
      const response = await mod.GoogleSignin.signIn();
      if (response.type === "cancelled") {
        throw codedError(PROVIDER_CANCELLED_CODE, "Google sign-in cancelled.");
      }
      const { idToken, user } = response.data;
      if (!idToken) {
        throw codedError(
          PROVIDER_MISSING_CREDENTIAL_CODE,
          "Google did not return an ID token.",
        );
      }
      return {
        idToken,
        email: user.email ?? null,
        displayName: user.name ?? null,
      };
    } catch (error) {
      const code = errorCode(error);
      if (code === PROVIDER_CANCELLED_CODE) throw error;
      if (code === PROVIDER_MISSING_CREDENTIAL_CODE) throw error;
      if (code === mod.statusCodes.SIGN_IN_CANCELLED) {
        throw codedError(PROVIDER_CANCELLED_CODE, "Google sign-in cancelled.");
      }
      if (code === mod.statusCodes.IN_PROGRESS) {
        throw codedError(
          PROVIDER_IN_PROGRESS_CODE,
          "A Google sign-in is already in progress.",
        );
      }
      if (code === mod.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw codedError(
          PROVIDER_UNAVAILABLE_CODE,
          "Google Play services are not available on this device.",
        );
      }
      throw codedError(PROVIDER_FAILED_CODE, "Google sign-in failed.");
    }
  },
  async signOut(): Promise<void> {
    const mod = await loadGoogleModule();
    if (!mod) return;
    await mod.GoogleSignin.signOut();
  },
};

// ---------------------------------------------------------------------------
// Apple adapter
// ---------------------------------------------------------------------------

type AppleModule = typeof import("expo-apple-authentication");

let appleModulePromise: Promise<AppleModule | null> | null = null;

function loadAppleModule(): Promise<AppleModule | null> {
  if (Platform.OS !== "ios") return Promise.resolve(null);
  if (!appleModulePromise) {
    appleModulePromise = import("expo-apple-authentication").catch(() => null);
  }
  return appleModulePromise;
}

const appleAdapter: ProviderSignInDeps["apple"] = {
  async isAvailable(): Promise<boolean> {
    const mod = await loadAppleModule();
    if (!mod) return false;
    try {
      return await mod.isAvailableAsync();
    } catch {
      return false;
    }
  },
  async signIn(hashedNonce: string): Promise<AppleProviderData> {
    const mod = await loadAppleModule();
    if (!mod) {
      throw codedError(
        PROVIDER_UNAVAILABLE_CODE,
        "Apple sign-in is not available in this build.",
      );
    }
    try {
      const credential = await mod.signInAsync({
        requestedScopes: [
          mod.AppleAuthenticationScope.FULL_NAME,
          mod.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
      if (!credential.identityToken) {
        throw codedError(
          PROVIDER_MISSING_CREDENTIAL_CODE,
          "Apple did not return an identity token.",
        );
      }
      const fullName = credential.fullName
        ? [credential.fullName.givenName, credential.fullName.familyName]
            .filter((part) => typeof part === "string" && part.length > 0)
            .join(" ") || null
        : null;
      return {
        identityToken: credential.identityToken,
        email: credential.email ?? null,
        fullName,
      };
    } catch (error) {
      const code = errorCode(error);
      if (code === PROVIDER_MISSING_CREDENTIAL_CODE) throw error;
      if (code === "ERR_REQUEST_CANCELED") {
        throw codedError(PROVIDER_CANCELLED_CODE, "Apple sign-in cancelled.");
      }
      throw codedError(PROVIDER_FAILED_CODE, "Apple sign-in failed.");
    }
  },
};

// ---------------------------------------------------------------------------
// Firebase exchange + pending-credential retention
// ---------------------------------------------------------------------------

interface PendingCredential {
  provider: "google.com" | "apple.com";
  credential: AuthCredential;
}

let pendingCredential: PendingCredential | null = null;

function identityFrom(result: UserCredential): ProviderIdentity {
  return {
    uid: result.user.uid,
    email: result.user.email ?? null,
    isNewUser: getAdditionalUserInfo(result)?.isNewUser ?? false,
  };
}

/**
 * On an account-exists refusal, extract the pending credential and
 * the account email from the Firebase error, retain the credential
 * here, and rethrow a normalized error the pure flow understands
 * (the original Firebase error is not propagated: its message text
 * is not part of the contract the flow renders).
 */
function normalizeExchangeError(
  provider: "google.com" | "apple.com",
  error: unknown,
): never {
  const code = errorCode(error);
  if (code === "auth/account-exists-with-different-credential") {
    const extracted =
      provider === "google.com"
        ? GoogleAuthProvider.credentialFromError(error as never)
        : OAuthProvider.credentialFromError(error as never);
    const email = (error as { customData?: { email?: unknown } }).customData
      ?.email;
    if (extracted && typeof email === "string" && email.length > 0) {
      pendingCredential = { provider, credential: extracted };
      throw Object.assign(
        new Error("Account exists with a different credential."),
        {
          code,
          email,
        },
      );
    }
  }
  throw error;
}

const firebaseDeps: ProviderSignInDeps["firebase"] = {
  async signInWithGoogle(idToken: string): Promise<ProviderIdentity> {
    const auth = getAuthInstance();
    if (!auth) {
      throw codedError(
        PROVIDER_UNAVAILABLE_CODE,
        "Sign-in is not initialized.",
      );
    }
    const credential = GoogleAuthProvider.credential(idToken);
    try {
      return identityFrom(await signInWithCredential(auth, credential));
    } catch (error) {
      normalizeExchangeError("google.com", error);
    }
  },
  async signInWithApple(
    identityToken: string,
    rawNonce: string,
  ): Promise<ProviderIdentity> {
    const auth = getAuthInstance();
    if (!auth) {
      throw codedError(
        PROVIDER_UNAVAILABLE_CODE,
        "Sign-in is not initialized.",
      );
    }
    const provider = new OAuthProvider("apple.com");
    const credential = provider.credential({
      idToken: identityToken,
      rawNonce,
    });
    try {
      return identityFrom(await signInWithCredential(auth, credential));
    } catch (error) {
      normalizeExchangeError("apple.com", error);
    }
  },
  async linkPendingCredential(): Promise<{ uid: string }> {
    const auth = getAuthInstance();
    const user = auth?.currentUser ?? null;
    if (!auth || !user) {
      throw codedError(
        "auth/no-current-user",
        "There is no signed-in user to link to.",
      );
    }
    if (!pendingCredential) {
      throw codedError(
        "auth/no-pending-credential",
        "There is no pending credential to link.",
      );
    }
    const result = await linkWithCredential(user, pendingCredential.credential);
    pendingCredential = null;
    return { uid: result.user.uid };
  },
  clearPendingCredential(): void {
    pendingCredential = null;
  },
  getCurrentUser(): { uid: string; email: string | null } | null {
    const user = getAuthInstance()?.currentUser ?? null;
    return user ? { uid: user.uid, email: user.email ?? null } : null;
  },
  async signOut(): Promise<void> {
    const auth = getAuthInstance();
    if (auth) await firebaseSignOut(auth);
  },
};

// ---------------------------------------------------------------------------
// Nonce + profile deps, and the shared flow instance
// ---------------------------------------------------------------------------

const nonceDeps: ProviderSignInDeps["nonce"] = {
  async generate(): Promise<{ rawNonce: string; hashedNonce: string }> {
    const Crypto = await import("expo-crypto");
    const bytes = await Crypto.getRandomBytesAsync(32);
    const rawNonce = Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce,
      { encoding: Crypto.CryptoEncoding.HEX },
    );
    return { rawNonce, hashedNonce };
  },
};

const profileDeps: ProviderSignInDeps["profile"] = {
  async checkProfile(uid) {
    try {
      const row = await api.get("/api/userbyuid", {
        schema: userProfileSchema,
      });
      return row.uid === uid ? "existing" : "unknown";
    } catch (error) {
      if (isApiErrorKind(error, "notFound")) return "missing";
      return "unknown";
    }
  },
};

/**
 * Apple first-consent persistence, bound to AsyncStorage (the same
 * storage the deletion stage marker uses) through the pure helpers
 * in `auth/appleConsent.ts`, which own the keying, merging, and
 * shape rules.
 */
const consentDeps: ProviderSignInDeps["consent"] = {
  async save(uid, data) {
    await saveAppleConsent(AsyncStorage, uid, data);
  },
  async load(uid) {
    return loadAppleConsent(AsyncStorage, uid);
  },
  async clear(uid) {
    await clearAppleConsent(AsyncStorage, uid);
  },
};

/**
 * The app-wide provider sign-in flow. A single instance is shared by
 * the auth screens on purpose: the pending-link and
 * pending-provisioning context it holds must survive navigation
 * between the login and sign-up/completion screens.
 */
export const providerSignInFlow = new ProviderSignInFlow({
  google: googleAdapter,
  apple: appleAdapter,
  firebase: firebaseDeps,
  nonce: nonceDeps,
  profile: profileDeps,
  consent: consentDeps,
});

/**
 * Run a provider's native flow and return a FRESH Firebase
 * credential for it, without signing in. Used by account deletion's
 * provider re-authentication (`auth/deletionClient.ts`): the caller
 * re-authenticates the current user with the credential and verifies
 * the identity itself. Adapter errors propagate with their codes —
 * in particular `provider/cancelled` when the user backs out of the
 * provider sheet, which the deletion flow treats as a resumable
 * cancellation, never a failure.
 */
export async function obtainFreshProviderCredential(
  provider: "google.com" | "apple.com",
): Promise<AuthCredential> {
  if (provider === "google.com") {
    const data = await googleAdapter.signIn();
    return GoogleAuthProvider.credential(data.idToken);
  }
  const nonce = await nonceDeps.generate();
  const data = await appleAdapter.signIn(nonce.hashedNonce);
  return new OAuthProvider("apple.com").credential({
    idToken: data.identityToken,
    rawNonce: nonce.rawNonce,
  });
}

/** Whether Google sign-in is configured in this build (button enablement). */
export function isGoogleSignInConfigured(): boolean {
  return config.googleWebClientId !== undefined;
}

/** Whether Apple sign-in can be offered on this device (iOS only). */
export async function isAppleSignInAvailable(): Promise<boolean> {
  return appleAdapter.isAvailable();
}

/** Load official native button artwork through the same optional SDK adapters. */
export async function loadProviderButtons() {
  const [google, apple] = await Promise.all([
    isGoogleSignInConfigured() ? loadGoogleModule() : Promise.resolve(null),
    loadAppleModule(),
  ]);
  return {
    Google: google?.GoogleSigninButton,
    Apple: apple?.AppleAuthenticationButton,
    appleStyles: apple?.AppleAuthenticationButtonStyle,
    appleTypes: apple?.AppleAuthenticationButtonType,
  };
}
