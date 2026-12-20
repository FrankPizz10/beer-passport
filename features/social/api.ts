import { z } from "zod";
import { api } from "../../api";
import type { ApiError } from "../../api/errors";
import { classifyFriendStatus, type FriendStatus } from "./relationship";

// GET /api/friends/:user2 returns confirmed friendship rows only.
const friendStatusSchema = z.array(z.unknown());
const userNameSchema = z.object({ user_name: z.string() });
const profileSchema = z.object({
  id: z.number(),
  user_name: z.string(),
  private: z.boolean(),
});

export { classifyFriendStatus, type FriendStatus } from "./relationship";

export async function getFriendStatus(userId: number): Promise<FriendStatus> {
  try {
    const result = await api.get<z.infer<typeof friendStatusSchema>>(
      `/api/friends/${userId}`,
      { schema: friendStatusSchema },
    );
    return classifyFriendStatus(result);
  } catch (error) {
    if ((error as ApiError)?.kind === "authorization") return "forbidden";
    throw error;
  }
}

/**
 * Resolve the minimal ID lookup through the existing authenticated username
 * lookup, which is the server's current contract for the privacy flag.
 */
export async function getOtherUserProfile(userId: number) {
  const identity = await api.get<z.infer<typeof userNameSchema>>(
    `/api/users/${userId}`,
    { schema: userNameSchema },
  );
  return api.get<z.infer<typeof profileSchema>>(
    `/api/userbyname/${encodeURIComponent(identity.user_name)}`,
    { schema: profileSchema },
  );
}
