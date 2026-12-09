/** Runtime schema for the server-computed collection progress returned by
 * GET /api/userbadges/:id and GET /api/userbadges/. */
import { z } from "zod";

export const userBadgeSchema = z.looseObject({
  id: z.string(),
  user_id: z.number(),
  earned: z.boolean(),
  progress: z.number(),
  updated_at: z.coerce.date(),
  collection: z.looseObject({
    id: z.number(),
    name: z.string(),
    difficulty: z.number(),
    description: z.string(),
  }),
});

export const userBadgesSchema = z.array(userBadgeSchema);
export type UserBadgeResponse = z.infer<typeof userBadgeSchema>;
