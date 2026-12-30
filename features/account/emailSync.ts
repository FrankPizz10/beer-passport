import { getAuthInstance } from "../../auth/firebase";
import { syncAccountEmail } from "./api";

export type EmailSyncTarget = { uid: string; email: string };

/** Only the current Firebase identity may supply the email sent to the server. */
export async function syncCurrentAccountEmail(target: EmailSyncTarget) {
  const matches = () => {
    const user = getAuthInstance()?.currentUser;
    return !!user && user.uid === target.uid && user.email === target.email;
  };
  if (!target.email || !matches()) throw new Error("Sign-in changed.");
  await syncAccountEmail(target.uid, target.email);
  if (!matches()) throw new Error("Sign-in changed.");
}

/** The self-profile is authoritative on restart. An unavailable profile can
 * still be repaired explicitly with the current signed-in email. */
export function needsEmailSync(
  uid: string,
  email: string,
  profile: import("../../auth/profile").ProfileState,
): boolean {
  if (profile.status === "error") return profile.uid === uid;
  if (profile.status !== "loaded" || profile.uid !== uid) return false;
  if (profile.profile.uid !== uid) return false;
  return (
    typeof profile.profile.email !== "string" || profile.profile.email !== email
  );
}
