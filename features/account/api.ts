import { z } from "zod";
import { api } from "../../api";

// The privacy route returns the basic projection, without a Firebase UID.
const privacyResponse = z.object({
  id: z.number(),
  user_name: z.string(),
  private: z.boolean(),
});

export async function updateAccountPrivacy(id: number, value: boolean) {
  const result = await api.put("/api/users/me/privacy", {
    body: { private: value },
    schema: privacyResponse,
  });
  if (result.id !== id || result.private !== value) {
    throw new Error("Privacy update could not be verified.");
  }
  return result;
}

const emailResponse = z.object({ uid: z.string(), email: z.string() });

export async function syncAccountEmail(uid: string, email: string) {
  const result = await api.patch("/api/users/email", {
    body: { email },
    schema: emailResponse,
  });
  if (result.uid !== uid || result.email !== email) {
    throw new Error("Email update could not be verified.");
  }
}
