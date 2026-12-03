/**
 * Runtime schemas for backend user rows (P0.4).
 *
 * Both shapes come from the `users` table as returned by the server
 * (verified against the server code):
 *
 * - `GET /api/userbyuid` returns the signed-in user's row
 *   (200) or 404 + `{ Error }` when the row does not exist.
 * - `DELETE /api/users/` returns the DELETED row on success (200);
 *   failures are 5xx + `{ Error }`, or a middleware 401. Account
 *   deletion verification (see `auth/deletion.ts`) requires the
 *   returned row's `uid` to match the signed-in Firebase UID, so `uid`
 *   is a required field here even though the profile UI does not use
 *   it directly.
 *
 * Loose objects, as in `api/schemas/beer.ts`: unknown fields from the
 * row pass through, required core fields are enforced.
 */
import { z } from "zod";

export const userProfileSchema = z.looseObject({
  id: z.number(),
  uid: z.string(),
  user_name: z.string(),
  private: z.boolean(),
});

export type UserProfileResponse = z.infer<typeof userProfileSchema>;

export const deletedUserSchema = z.looseObject({
  uid: z.string(),
});

export type DeletedUserResponse = z.infer<typeof deletedUserSchema>;
