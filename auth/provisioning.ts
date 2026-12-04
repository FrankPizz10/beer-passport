/**
 * Backend profile provisioning (P0.9).
 *
 * A BeerPassport account is two things: a Firebase identity and a
 * backend profile row (`POST /api/users/`). Sign-up creates the
 * identity first and the profile second, so the profile step can be
 * interrupted (network drop, app killed, server error) after the
 * identity already exists. Pre-P0.9 the sign-up screen handled that
 * by DELETING the just-created Firebase identity — a destructive
 * rollback for a routine, recoverable failure. Provisioning is now a
 * recoverable, idempotent step of its own:
 *
 * - The identity is never deleted because provisioning failed. The
 *   user signs in, the profile loader reports the row as `missing`
 *   (see `auth/profile.ts`), and provisioning is completed or retried
 *   from the profile-completion screen.
 * - A retry cannot create a duplicate profile or a second identity.
 *   The identity already exists (provisioning never creates one),
 *   and the server contract — verified against the backend code —
 *   makes the repeat POST safe to interpret: `POST /api/users/`
 *   requires `uid`, `email`, `age`, and `user_name`, binds the row
 *   to the caller's verified token UID, and creates the row with
 *   Prisma. A repeat call for the same account therefore fails with
 *   HTTP 400 `{ Error: "User already exists" }` (the unique
 *   constraint on uid/email/user_name), it does not create a second
 *   row. This module treats that specific response as a question —
 *   "is the existing row THIS user's?" — and answers it with the
 *   profile read (`GET /api/userbyuid`): if the row loads and its
 *   UID matches, the earlier attempt had in fact succeeded and
 *   provisioning is complete (`alreadyExisted`); if no row exists
 *   for this UID, the conflict is on the user_name or email belonging
 *   to a DIFFERENT account (`conflict`) and the user must choose
 *   different values.
 *
 * Every dependency is injected, so the behavior is exercised against
 * mocks in `scripts/test-auth.mjs`. The app wiring (typed API client)
 * lives in `auth/provisioningClient.ts`.
 */
import type { ProfileData } from "./profile";

export interface ProvisionProfileInput {
  uid: string;
  email: string;
  userName: string;
  /** Age in years; the server requires it and parses it as an integer. */
  age: number;
}

export type ProvisionProfileOutcome =
  /** The profile row was created by this call. */
  | { status: "created"; profile: ProfileData }
  /**
   * A previous attempt had already created this user's row (the
   * repeat POST was answered "User already exists" and the profile
   * read confirmed the row belongs to this UID). Provisioning is
   * complete; nothing was duplicated.
   */
  | { status: "alreadyExisted"; profile: ProfileData }
  /**
   * The user_name or email is already used by a different account.
   * The user must pick different values; retrying unchanged will
   * fail the same way.
   */
  | { status: "conflict"; message: string }
  /**
   * The server rejected the submitted values (e.g. its user_name
   * rules). The user must change the input; the message is safe and
   * actionable.
   */
  | { status: "rejected"; message: string }
  /**
   * A transient failure (network, server error, or an unverifiable
   * state). Provisioning can be retried as-is; the identity is
   * untouched either way.
   */
  | { status: "failed"; message: string };

export interface ProvisionProfileDeps {
  /**
   * Create the profile row through the API (`POST /api/users/`).
   * Resolves with the created row; throws an ApiError-shaped failure
   * (see `errorKind`/`errorStatus`/`errorServerMessage` expectations
   * in `isAlreadyExistsError`) on any failure.
   */
  createProfile(input: ProvisionProfileInput): Promise<ProfileData>;
  /**
   * Read the signed-in user's profile row (`GET /api/userbyuid`).
   * Throws a `notFound`-kind failure when no row exists.
   */
  loadProfile(uid: string): Promise<ProfileData>;
}

interface ApiErrorShape {
  kind?: unknown;
  status?: unknown;
  serverMessage?: unknown;
}

function errorShape(error: unknown): ApiErrorShape {
  return typeof error === "object" && error !== null
    ? (error as ApiErrorShape)
    : {};
}

/**
 * The server's duplicate-row answer, exactly as the backend produces
 * it: HTTP 400 (the API client's `validation` kind) with the server
 * message "User already exists" (the Prisma unique-constraint branch
 * of `POST /api/users/`). Anything else that merely looks similar is
 * NOT treated as a duplicate.
 */
function isAlreadyExistsError(error: unknown): boolean {
  const shape = errorShape(error);
  return (
    shape.kind === "validation" &&
    shape.status === 400 &&
    shape.serverMessage === "User already exists"
  );
}

function isNotFoundError(error: unknown): boolean {
  return errorShape(error).kind === "notFound";
}

const FAILED_MESSAGE =
  "Your profile could not be saved. Check your connection and try again — your sign-in is safe, and finishing setup will pick up where this left off.";
const CONFLICT_MESSAGE =
  "That username or email is already used by another account. Please choose a different username and try again.";
const REJECTED_FALLBACK_MESSAGE =
  "Those profile details were not accepted. Check them and try again.";

/** Map the server's 400 rejections to safe, actionable copy. */
function rejectedMessage(error: unknown): string {
  const serverMessage = errorShape(error).serverMessage;
  if (serverMessage === "Inavlid username!") {
    // The server's user_name rule (its spelling of the message is
    // the server's own; it is never shown to the user verbatim).
    return "That username is not allowed. Please choose another username.";
  }
  return REJECTED_FALLBACK_MESSAGE;
}

/**
 * Provision the backend profile for an existing Firebase identity.
 * Never creates or deletes an identity, and never throws: every
 * failure is a typed outcome the caller renders.
 */
export async function provisionProfile(
  deps: ProvisionProfileDeps,
  input: ProvisionProfileInput,
): Promise<ProvisionProfileOutcome> {
  let createError: unknown;
  try {
    const profile = await deps.createProfile(input);
    return { status: "created", profile };
  } catch (error) {
    createError = error;
  }

  if (isAlreadyExistsError(createError)) {
    // A row with this uid, email, or user_name exists. Determine
    // whose it is before concluding anything: the profile read is
    // bound to the caller's token, so a row that loads IS this
    // user's row (its UID is still checked explicitly).
    try {
      const profile = await deps.loadProfile(input.uid);
      if (profile.uid === input.uid) {
        return { status: "alreadyExisted", profile };
      }
      return { status: "conflict", message: CONFLICT_MESSAGE };
    } catch (loadError) {
      if (isNotFoundError(loadError)) {
        // No row for this UID: the unique conflict is on user_name
        // or email owned by a different account.
        return { status: "conflict", message: CONFLICT_MESSAGE };
      }
      // The state cannot be verified right now (outage mid-recovery).
      // Retryable: a later attempt re-runs the same interpretation.
      return { status: "failed", message: FAILED_MESSAGE };
    }
  }

  const shape = errorShape(createError);
  if (shape.kind === "validation" && shape.status === 400) {
    return { status: "rejected", message: rejectedMessage(createError) };
  }

  return { status: "failed", message: FAILED_MESSAGE };
}
