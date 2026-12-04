/**
 * App wiring for profile provisioning (P0.9).
 *
 * `provisionProfile` (`auth/provisioning.ts`) is pure orchestration
 * with injected dependencies; this module binds it to the typed API
 * client (P0.3):
 *
 * - the create goes to the same endpoint sign-up has always used
 *   (`POST /api/users/`) with the same body fields (`uid`, `email`,
 *   `age`, `user_name`) — no endpoint or field was invented — and
 *   the response is validated against the existing profile schema;
 * - the verification read is the existing profile endpoint
 *   (`GET /api/userbyuid`).
 *
 * `retryOnAuthRefresh` is set on the POST deliberately: the client's
 * 401 handling only retries when the refreshed token differs, and a
 * request rejected by the auth middleware never reached the handler,
 * so the retry cannot double-create. A create whose response was
 * genuinely lost is NOT retried by the client (that is not a 401);
 * it is recovered by `provisionProfile`'s own already-exists
 * interpretation on the user's next attempt.
 */
import { api } from "../api/index";
import { userProfileSchema } from "../api/schemas/user";
import {
  provisionProfile,
  type ProvisionProfileDeps,
  type ProvisionProfileInput,
  type ProvisionProfileOutcome,
} from "./provisioning";
import type { ProfileData } from "./profile";

const provisioningDeps: ProvisionProfileDeps = {
  async createProfile(input: ProvisionProfileInput): Promise<ProfileData> {
    const row = await api.post("/api/users/", {
      body: {
        uid: input.uid,
        email: input.email,
        age: input.age,
        user_name: input.userName,
      },
      schema: userProfileSchema,
      retryOnAuthRefresh: true,
    });
    return row;
  },
  async loadProfile(): Promise<ProfileData> {
    const row = await api.get("/api/userbyuid", {
      schema: userProfileSchema,
    });
    return row;
  },
};

/** Provision the signed-in user's backend profile through the API. */
export function provisionProfileWithApi(
  input: ProvisionProfileInput,
): Promise<ProvisionProfileOutcome> {
  return provisionProfile(provisioningDeps, input);
}
