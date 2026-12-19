import { z } from "zod";
import { api } from "../../api";
import type { ApiError } from "../../api/errors";
import { classifyFriendStatus, type FriendStatus } from "./relationship";

// GET /api/friends/:user2 currently returns the relationship rows. The
// server may also return a pending request record for private accounts.
const friendStatusSchema = z.array(z.unknown());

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
