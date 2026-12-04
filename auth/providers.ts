import type { AppleConsentData } from "./appleConsent";

/**
 * Social provider sign-in orchestration (P0.9, hub §14.5).
 *
 * Google (iOS + Android) and Apple (iOS) sign-in, with Firebase Auth
 * remaining the only identity provider: the native provider produces
 * a credential, the credential is exchanged with Firebase
 * (`signInWithCredential`), and from that instant the ordinary P0.4
 * session/profile machinery owns the result. This module is the pure
 * orchestration — provider SDKs, Firebase, the nonce source, and the
 * profile check are all injected dependencies, so the whole flow
 * (including the account-linking state machine) is exercised against
 * mocks in `scripts/test-auth.mjs`. The app wiring lives in
 * `auth/providersClient.ts`.
 *
 * ## Account linking and duplicate-account recovery
 *
 * A provider sign-in must never create a second identity for someone
 * who already has an account. When the provider account's email
 * belongs to an existing Firebase user who signed up another way,
 * Firebase refuses the exchange with
 * `auth/account-exists-with-different-credential`. That is NOT a
 * dead end and NOT a new account: the flow
 *
 * 1. captures the pending credential (the wiring extracts it from
 *    the Firebase error and retains it — the credential itself never
 *    enters this module, only the fact that one is pending),
 * 2. lands in the explicit `linkingRequired` outcome: the UI tells
 *    the user the email already has an account and asks them to sign
 *    in with the method they originally used, and
 * 3. once that sign-in has happened, the link completes onto the
 *    SAME account — but only after verifying the signed-in account
 *    IS the collision's account (its email must match the email the
 *    collision referred to). A different signed-in account aborts
 *    the link and discards the pending credential; a provider
 *    credential is never linked onto an unintended account
 *    (P0.9 review finding 2).
 *
 * The recovery deliberately does NOT consult
 * `fetchSignInMethodsForEmail`: with Firebase email-enumeration
 * protection enabled (the project's configuration), that call
 * returns an empty list and reveals nothing, so the copy never
 * claims to know which method the existing account uses — it asks
 * the user to sign in the way they originally did. (Verified
 * against the installed Firebase JS SDK: the collision surfaces as
 * `auth/account-exists-with-different-credential` with the account
 * email on `error.customData.email`, and the pending credential is
 * recoverable from the same error via the provider's
 * `credentialFromError`, which reads `customData._tokenResponse`.)
 *
 * Link completion is driven from the auth provider layer
 * (`handleSessionSignedIn`), not from a screen: sign-in triggers
 * auth-state navigation that can unmount the login screen while a
 * link is in flight, so the attempt is single-flight, deduped per
 * pending link, and its outcome is recorded on this flow
 * (`getLastLinkOutcome`) where the provider layer surfaces it in a
 * banner that survives navigation.
 *
 * The pending credential's scope is deliberately narrow: it lives
 * only in the wiring layer's memory (never persisted), is bound to
 * the collision's email and provider, and is cleared on link
 * success, on every terminal link outcome, on sign-out, on account
 * switch, and when a new provider sign-in flow starts.
 *
 * The other collisions are handled deliberately too:
 * `auth/credential-already-in-use` (the provider account already
 * belongs to a different BeerPassport identity) and
 * `auth/provider-already-linked` (already linked here) resolve the
 * pending link with an explanation instead of an error loop.
 *
 * ## Cancellation is not an error
 *
 * A user backing out of the provider sheet produces the
 * `cancelled` outcome: no Firebase call was made, no error is shown,
 * and nothing is reported anywhere (cancellation is an expected
 * state, like it is in the monitoring classification).
 *
 * ## Apple specifics
 *
 * Apple receives the SHA-256 hash of a random nonce; the raw nonce
 * goes to the Firebase credential (Firebase's documented flow), so
 * the identity token is bound to this sign-in attempt. Apple returns
 * the user's name and email ONLY on the first authorization: they
 * are captured on the outcome (and into the pending-provisioning
 * record) at that moment, treated as absent ever after, and never
 * used to overwrite an existing profile. Private relay addresses are
 * ordinary emails as far as this flow is concerned.
 *
 * Because an interruption between that first consent and profile
 * provisioning would lose the data forever (later authorizations
 * omit it), first-consent data is also persisted on device, scoped
 * to the Firebase UID it belongs to (`auth/appleConsent.ts`): it is
 * merged (never erased by a later data-less authorization), applied
 * only to that same UID's provisioning, and cleared when
 * provisioning completes or the session ends first (P0.9 review
 * finding 4).
 *
 * ## Provider availability degrades, never crashes
 *
 * A binary without the native modules, or a build without the Google
 * web client ID configured, reports the affected provider as
 * `unavailable` and leaves every other sign-in method untouched.
 */

/** The Firebase provider IDs this flow supports. */
export type SocialProviderId = "google.com" | "apple.com";

/** What the native Google flow produced (adapter-normalized). */
export interface GoogleProviderData {
  idToken: string;
  email: string | null;
  displayName: string | null;
}

/** What the native Apple flow produced (adapter-normalized). */
export interface AppleProviderData {
  identityToken: string;
  /**
   * First authorization only; null on every later sign-in. Never
   * assume it is present.
   */
  email: string | null;
  /** First authorization only, same rule as `email`. */
  fullName: string | null;
}

/** The Firebase identity after a successful credential exchange. */
export interface ProviderIdentity {
  uid: string;
  email: string | null;
  isNewUser: boolean;
}

/** Adapter-level failure codes (thrown by the injected adapters). */
export const PROVIDER_CANCELLED_CODE = "provider/cancelled";
export const PROVIDER_IN_PROGRESS_CODE = "provider/in-progress";
export const PROVIDER_UNAVAILABLE_CODE = "provider/unavailable";
export const PROVIDER_MISSING_CREDENTIAL_CODE = "provider/missing-credential";
export const PROVIDER_FAILED_CODE = "provider/failed";

/** Firebase error codes this flow handles deliberately. */
const ACCOUNT_EXISTS_CODE = "auth/account-exists-with-different-credential";
const CREDENTIAL_IN_USE_CODE = "auth/credential-already-in-use";
const PROVIDER_ALREADY_LINKED_CODE = "auth/provider-already-linked";
const REQUIRES_RECENT_LOGIN_CODE = "auth/requires-recent-login";

export type ProviderProfileStatus = "existing" | "missing" | "unknown";

/**
 * What profile completion needs for a signed-in identity that has no
 * backend profile yet: the UID, the identity's email (the profile
 * contract requires one), and a display-name hint captured from the
 * provider (Apple first consent / Google profile). Completion itself
 * lives in `auth/provisioning.ts`.
 */
export interface PendingProvisioning {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** Prefill from an interrupted email sign-up form, when known. */
  userName?: string;
  /** Prefill from an interrupted email sign-up form, when known. */
  age?: string;
}

export type ProviderSignInOutcome =
  | {
      status: "signedIn";
      provider: SocialProviderId;
      uid: string;
      /** "missing" means the identity is new to the backend: route to profile completion. */
      profileStatus: ProviderProfileStatus;
    }
  | { status: "cancelled"; provider: SocialProviderId }
  | {
      status: "linkingRequired";
      provider: SocialProviderId;
      email: string;
      message: string;
    }
  | { status: "unavailable"; provider: SocialProviderId; message: string }
  | { status: "error"; provider: SocialProviderId; message: string };

/** A provider credential waiting to be linked to an existing account. */
export interface PendingLink {
  provider: SocialProviderId;
  /** The email the collision referred to; the link may only land on this account. */
  email: string;
}

export type LinkOutcome =
  | { status: "linked"; provider: SocialProviderId; uid: string }
  | { status: "noPendingLink" }
  | { status: "notSignedIn"; message: string }
  | { status: "alreadyResolved"; provider: SocialProviderId; message: string }
  /**
   * A different account than the collision's is signed in. The link
   * was NOT attempted and the pending credential was discarded:
   * linking onto an unintended account is the one outcome this flow
   * must never produce.
   */
  | { status: "wrongAccount"; provider: SocialProviderId; message: string }
  | { status: "error"; message: string };

export interface ProviderSignInDeps {
  google: {
    /** True when Google sign-in is configured in this build (web client ID present). */
    isConfigured(): boolean;
    /**
     * Run the native Google flow. Resolves with the ID token;
     * rejects with a coded adapter error (`provider/cancelled`,
     * `provider/missing-credential`, `provider/unavailable`,
     * `provider/failed`).
     */
    signIn(): Promise<GoogleProviderData>;
    /** Clear the Google SDK's own session (best-effort at sign-out). */
    signOut(): Promise<void>;
  };
  apple: {
    /** True when Sign In with Apple is available on this device (iOS). */
    isAvailable(): Promise<boolean>;
    /**
     * Run the native Apple flow with the hashed nonce. Resolves with
     * the identity token and any first-consent data; rejects with a
     * coded adapter error.
     */
    signIn(hashedNonce: string): Promise<AppleProviderData>;
  };
  firebase: {
    /**
     * Exchange a Google ID token with Firebase. On
     * `auth/account-exists-with-different-credential` the wiring
     * extracts and retains the pending credential and rethrows an
     * error carrying the account `email` (see `accountExistsEmail`).
     */
    signInWithGoogle(idToken: string): Promise<ProviderIdentity>;
    /** Exchange an Apple identity token + raw nonce with Firebase. Same account-exists rule. */
    signInWithApple(
      identityToken: string,
      rawNonce: string,
    ): Promise<ProviderIdentity>;
    /**
     * Link the retained pending credential to the currently
     * signed-in user. Rejects with Firebase error codes
     * (`auth/credential-already-in-use`,
     * `auth/provider-already-linked`,
     * `auth/requires-recent-login`, ...).
     */
    linkPendingCredential(): Promise<{ uid: string }>;
    /**
     * Drop the retained pending credential without linking it. The
     * flow calls this whenever the pending link is consumed or
     * discarded, so a stale credential can never be linked later by
     * accident.
     */
    clearPendingCredential(): void;
    /**
     * The live session's identity (UID + email), or null when signed
     * out. The email is what the link verification compares against
     * the collision's email.
     */
    getCurrentUser(): { uid: string; email: string | null } | null;
    /** Sign the Firebase session out. */
    signOut(): Promise<void>;
  };
  consent: {
    /**
     * Persist Apple first-consent data for `uid` (merge semantics:
     * omitted fields keep stored values). See `auth/appleConsent.ts`.
     */
    save(uid: string, data: AppleConsentData): Promise<void>;
    /** The stored first-consent data for `uid`, or null. */
    load(uid: string): Promise<AppleConsentData | null>;
    /** Drop the stored first-consent data for `uid`. */
    clear(uid: string): Promise<void>;
  };
  nonce: {
    /** A fresh nonce pair: raw for Firebase, SHA-256 hash for Apple. */
    generate(): Promise<{ rawNonce: string; hashedNonce: string }>;
  };
  profile: {
    /**
     * Whether the backend has a profile row for `uid`. "unknown"
     * covers any failure (outage included): identity is never gated
     * on the answer, it only decides whether profile completion is
     * offered immediately.
     */
    checkProfile(uid: string): Promise<ProviderProfileStatus>;
  };
}

interface CodedError {
  code?: unknown;
  email?: unknown;
}

function errorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null) {
    const code = (error as CodedError).code;
    if (typeof code === "string") return code;
  }
  return null;
}

/** The account email Firebase attaches to an account-exists error. */
function accountExistsEmail(error: unknown): string | null {
  if (typeof error === "object" && error !== null) {
    const email = (error as CodedError).email;
    if (typeof email === "string" && email.length > 0) return email;
  }
  return null;
}

function providerName(provider: SocialProviderId): string {
  return provider === "google.com" ? "Google" : "Apple";
}

/** Safe, actionable copy for failures. Raw provider/Firebase text is never surfaced. */
function failureMessage(
  provider: SocialProviderId,
  code: string | null,
): string {
  const name = providerName(provider);
  switch (code) {
    case PROVIDER_IN_PROGRESS_CODE:
      return "A sign-in is already in progress. Please wait for it to finish.";
    case PROVIDER_MISSING_CREDENTIAL_CODE:
      return `${name} did not return a usable credential. Please try again.`;
    case "auth/invalid-credential":
      return `That ${name} sign-in could not be verified. Please try again.`;
    case "auth/user-disabled":
      return "This account has been disabled. Please contact support.";
    case "auth/network-request-failed":
      return "A network error interrupted sign-in. Check your connection and try again.";
    case "auth/operation-not-allowed":
      return `${name} sign-in is not enabled yet. Please use another sign-in method.`;
    case CREDENTIAL_IN_USE_CODE:
      return `That ${name} account is already connected to a different Beer Passport account. Sign in with that account instead.`;
    default:
      return `${name} sign-in failed. Please try again.`;
  }
}

function unavailableMessage(provider: SocialProviderId): string {
  return provider === "google.com"
    ? "Google sign-in is not available in this build."
    : "Apple sign-in is not available on this device.";
}

export class ProviderSignInFlow {
  private inFlight = false;
  private pendingLink: PendingLink | null = null;
  private pendingProvisioning: PendingProvisioning | null = null;
  /**
   * The in-flight (or most recent) link attempt, keyed to the
   * pending link it belongs to. `handleSessionSignedIn` dedupes on
   * this: auth-state effects can fire repeatedly, and a remount
   * mid-link must join the same attempt, never start a second one.
   */
  private linkAttempt: {
    pending: PendingLink;
    promise: Promise<LinkOutcome>;
  } | null = null;
  /** The most recent terminal link outcome, for the UI banner. */
  private lastLinkOutcome: LinkOutcome | null = null;

  constructor(private readonly deps: ProviderSignInDeps) {}

  getPendingLink(): PendingLink | null {
    return this.pendingLink;
  }

  getPendingProvisioning(): PendingProvisioning | null {
    return this.pendingProvisioning;
  }

  /** The most recent terminal link outcome (null when none). */
  getLastLinkOutcome(): LinkOutcome | null {
    return this.lastLinkOutcome;
  }

  /** The banner was dismissed; forget the recorded outcome. */
  clearLastLinkOutcome(): void {
    this.lastLinkOutcome = null;
  }

  /**
   * Record (or replace) the pending-provisioning context. The
   * provider sign-in path sets this itself; the email sign-up screen
   * sets it when provisioning is interrupted after the identity was
   * created, so completion resumes through the same screen.
   */
  setPendingProvisioning(pending: PendingProvisioning | null): void {
    this.pendingProvisioning = pending;
  }

  /**
   * Profile completion finished; the context is consumed, and any
   * stored Apple first-consent data for that UID is cleared with it
   * (its only purpose was to survive until provisioning).
   */
  async clearPendingProvisioning(): Promise<void> {
    const pending = this.pendingProvisioning;
    this.pendingProvisioning = null;
    if (pending) {
      await this.deps.consent.clear(pending.uid).catch(() => undefined);
    }
  }

  /**
   * Discard the pending link and the wiring's retained credential.
   * Used on every terminal link outcome, on sign-out, on account
   * switch, and when a new provider sign-in supersedes the stale
   * collision context.
   */
  private discardPendingLink(): void {
    this.pendingLink = null;
    this.linkAttempt = null;
    try {
      this.deps.firebase.clearPendingCredential();
    } catch {
      // Clearing is hygiene; a throwing wiring shim must not break
      // the flow that is trying to discard the credential.
    }
  }

  async signInWithGoogle(): Promise<ProviderSignInOutcome> {
    return this.runSignIn("google.com", async () => {
      if (!this.deps.google.isConfigured()) {
        return { kind: "unavailable" as const };
      }
      const data = await this.deps.google.signIn();
      return {
        kind: "credential" as const,
        exchange: () => this.deps.firebase.signInWithGoogle(data.idToken),
        consent: { email: data.email, displayName: data.displayName },
      };
    });
  }

  async signInWithApple(): Promise<ProviderSignInOutcome> {
    return this.runSignIn("apple.com", async () => {
      if (!(await this.deps.apple.isAvailable())) {
        return { kind: "unavailable" as const };
      }
      const nonce = await this.deps.nonce.generate();
      const data = await this.deps.apple.signIn(nonce.hashedNonce);
      return {
        kind: "credential" as const,
        exchange: () =>
          this.deps.firebase.signInWithApple(
            data.identityToken,
            nonce.rawNonce,
          ),
        consent: { email: data.email, displayName: data.fullName },
      };
    });
  }

  private async runSignIn(
    provider: SocialProviderId,
    obtain: () => Promise<
      | { kind: "unavailable" }
      | {
          kind: "credential";
          exchange: () => Promise<ProviderIdentity>;
          consent: { email: string | null; displayName: string | null };
        }
    >,
  ): Promise<ProviderSignInOutcome> {
    // Single-flight: a second tap while a provider sheet or the
    // exchange is in flight is turned away, never stacked (the same
    // discipline as the deletion flow).
    if (this.inFlight) {
      return {
        status: "error",
        provider,
        message: failureMessage(provider, PROVIDER_IN_PROGRESS_CODE),
      };
    }
    this.inFlight = true;
    // A fresh attempt with the SAME provider supersedes that
    // provider's stale collision context: it either signs into the
    // intended account directly (nothing left to link) or collides
    // again and records a fresh pending link. A DIFFERENT provider's
    // pending link is kept — signing in with it may be exactly the
    // recovery sign-in the link is waiting for.
    if (this.pendingLink && this.pendingLink.provider === provider) {
      this.discardPendingLink();
    }
    try {
      const obtained = await obtain();
      if (obtained.kind === "unavailable") {
        return {
          status: "unavailable",
          provider,
          message: unavailableMessage(provider),
        };
      }

      let identity: ProviderIdentity;
      try {
        identity = await obtained.exchange();
      } catch (error) {
        return this.handleExchangeError(provider, error);
      }

      const profileStatus = await this.checkProfileSafely(identity.uid);
      if (provider === "apple.com") {
        await this.applyAppleConsent(
          identity.uid,
          obtained.consent,
          profileStatus,
        );
      }
      if (profileStatus === "missing") {
        let consentEmail = obtained.consent.email;
        let consentName = obtained.consent.displayName;
        if (
          provider === "apple.com" &&
          (consentEmail === null || consentName === null)
        ) {
          // An earlier first authorization may have captured what
          // this one omitted; the stored consent is keyed to this
          // UID, so it can only ever be this identity's own data.
          const stored = await this.deps.consent
            .load(identity.uid)
            .catch(() => null);
          if (stored) {
            consentEmail = consentEmail ?? stored.email;
            consentName = consentName ?? stored.fullName;
          }
        }
        this.pendingProvisioning = {
          uid: identity.uid,
          email: identity.email ?? consentEmail,
          displayName: consentName,
        };
      }
      return {
        status: "signedIn",
        provider,
        uid: identity.uid,
        profileStatus,
      };
    } catch (error) {
      const code = errorCode(error);
      if (code === PROVIDER_CANCELLED_CODE) {
        return { status: "cancelled", provider };
      }
      if (code === PROVIDER_UNAVAILABLE_CODE) {
        return {
          status: "unavailable",
          provider,
          message: unavailableMessage(provider),
        };
      }
      return {
        status: "error",
        provider,
        message: failureMessage(provider, code),
      };
    } finally {
      this.inFlight = false;
    }
  }

  /**
   * Apple first-consent bookkeeping (finding 4). When the profile
   * already exists there is nothing to provision: any stored consent
   * for this UID is a leftover from an interrupted earlier attempt
   * and is cleared. Otherwise, consent data from this authorization
   * is persisted (merge semantics in the store) so an interruption
   * before provisioning cannot lose it.
   */
  private async applyAppleConsent(
    uid: string,
    consent: { email: string | null; displayName: string | null },
    profileStatus: ProviderProfileStatus,
  ): Promise<void> {
    try {
      if (profileStatus === "existing") {
        await this.deps.consent.clear(uid);
      } else if (consent.email !== null || consent.displayName !== null) {
        await this.deps.consent.save(uid, {
          email: consent.email,
          fullName: consent.displayName,
        });
      }
    } catch {
      // Consent persistence is best-effort: losing it degrades the
      // provisioning prefill, never the sign-in itself.
    }
  }

  private async handleExchangeError(
    provider: SocialProviderId,
    error: unknown,
  ): Promise<ProviderSignInOutcome> {
    const code = errorCode(error);
    if (code === ACCOUNT_EXISTS_CODE) {
      const email = accountExistsEmail(error);
      if (email) {
        this.pendingLink = { provider, email };
        return {
          status: "linkingRequired",
          provider,
          email,
          // Enumeration protection means the app cannot know which
          // method the existing account uses, and the copy must not
          // pretend otherwise: the user is asked for the method
          // THEY originally used.
          message:
            `That email already has a Beer Passport account. ` +
            `Sign in with the method you originally used for that account, ` +
            `and ${providerName(provider)} will be linked to it.`,
        };
      }
    }
    return {
      status: "error",
      provider,
      message: failureMessage(provider, code),
    };
  }

  private async checkProfileSafely(
    uid: string,
  ): Promise<ProviderProfileStatus> {
    try {
      return await this.deps.profile.checkProfile(uid);
    } catch {
      return "unknown";
    }
  }

  /**
   * The auth-provider layer's entry point when a session resolves as
   * signed in: if a provider link is pending, attempt it now.
   * Attempts are deduped per pending link — repeated calls (effect
   * re-fires, remounts, a second trigger while the first attempt is
   * still in flight) join the SAME attempt, so the link is applied
   * exactly once and every caller observes the same outcome. The
   * outcome is also recorded (`getLastLinkOutcome`) for the banner
   * the provider layer renders. Returns null when nothing is
   * pending.
   */
  handleSessionSignedIn(): Promise<LinkOutcome | null> {
    const pending = this.pendingLink;
    if (!pending) return Promise.resolve(null);
    if (this.linkAttempt && this.linkAttempt.pending === pending) {
      return this.linkAttempt.promise;
    }
    const promise = this.completePendingLink().then((outcome) => {
      // A retryable outcome leaves the pending link in place; clear
      // the attempt record so the NEXT sign-in trigger retries the
      // link instead of re-reporting this settled attempt. Terminal
      // outcomes already discarded the pending link (and the record
      // with it), so this only fires for the retryable case.
      if (
        this.linkAttempt?.pending === pending &&
        this.pendingLink === pending
      ) {
        this.linkAttempt = null;
      }
      return outcome;
    });
    this.linkAttempt = { pending, promise };
    return promise;
  }

  /**
   * Link the pending provider credential to the account the user has
   * since signed into with its existing method — after verifying the
   * signed-in account IS the collision's account (its email must
   * match the email the collision referred to; an unverifiable or
   * different account aborts the link and discards the credential).
   * Consumes the pending link on success, on the two "already
   * resolved" collisions, and on the wrong-account abort; keeps it
   * on retryable failures.
   */
  async completePendingLink(): Promise<LinkOutcome> {
    const pending = this.pendingLink;
    if (!pending) return { status: "noPendingLink" };
    const current = this.deps.firebase.getCurrentUser();
    if (!current) {
      return {
        status: "notSignedIn",
        message:
          "Sign in with your existing method first; the link will complete right after.",
      };
    }
    if (!emailsMatch(current.email, pending.email)) {
      // Fail closed: the account that is signed in is not provably
      // the account the collision belongs to, so the credential must
      // NOT be linked here. The pending credential is discarded —
      // retaining it would let a later, unrelated sign-in inherit a
      // link it was never verified for.
      this.discardPendingLink();
      return this.recordLinkOutcome({
        status: "wrongAccount",
        provider: pending.provider,
        message:
          `You are signed in with a different account than the one that email belongs to, ` +
          `so ${providerName(pending.provider)} was not linked. Sign in with the account for ` +
          `${pending.email} if you want to link it.`,
      });
    }
    try {
      const linked = await this.deps.firebase.linkPendingCredential();
      this.discardPendingLink();
      return this.recordLinkOutcome({
        status: "linked",
        provider: pending.provider,
        uid: linked.uid,
      });
    } catch (error) {
      const code = errorCode(error);
      if (code === PROVIDER_ALREADY_LINKED_CODE) {
        this.discardPendingLink();
        return this.recordLinkOutcome({
          status: "alreadyResolved",
          provider: pending.provider,
          message: `${providerName(pending.provider)} is already linked to this account.`,
        });
      }
      if (code === CREDENTIAL_IN_USE_CODE) {
        this.discardPendingLink();
        return this.recordLinkOutcome({
          status: "alreadyResolved",
          provider: pending.provider,
          message: `That ${providerName(pending.provider)} account is already connected to a different Beer Passport account, so it cannot be linked here.`,
        });
      }
      if (code === REQUIRES_RECENT_LOGIN_CODE) {
        return this.recordLinkOutcome({
          status: "error",
          message:
            "For your security, linking needs a fresh sign-in. Sign out, sign back in with your existing method, and the link will be offered again.",
        });
      }
      return this.recordLinkOutcome({
        status: "error",
        message:
          "Linking did not finish. You are signed in; linking can be retried from the sign-in screen.",
      });
    }
  }

  private recordLinkOutcome(outcome: LinkOutcome): LinkOutcome {
    this.lastLinkOutcome = outcome;
    return outcome;
  }

  /**
   * Sign out of everything: the Google SDK session is cleared
   * best-effort (its failure must never trap the user in a session),
   * then the Firebase session ends, which drives the ordinary P0.4
   * sign-out machinery (session state, cache isolation). Pending
   * link/provisioning context belongs to the signed-out identity and
   * is dropped; stored Apple consent for an identity whose
   * provisioning never completed is dropped with it (abandonment —
   * see `auth/appleConsent.ts`).
   */
  async signOut(): Promise<void> {
    try {
      await this.deps.google.signOut();
    } catch {
      // Best-effort only: a stale provider session is a convenience
      // problem, never a reason to keep the Firebase session alive.
    }
    const abandonedUid = this.pendingProvisioning?.uid ?? null;
    this.discardPendingLink();
    this.pendingProvisioning = null;
    if (abandonedUid) {
      await this.deps.consent.clear(abandonedUid).catch(() => undefined);
    }
    await this.deps.firebase.signOut();
  }
}

/**
 * Whether two email addresses denote the same account email.
 * Case-insensitive (Firebase treats account emails
 * case-insensitively); a missing address on either side is NOT a
 * match — the link verification fails closed.
 */
function emailsMatch(a: string | null, b: string): boolean {
  if (a === null) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
