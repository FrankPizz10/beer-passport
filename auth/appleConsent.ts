/**
 * Apple first-consent data persistence (P0.9 review finding 4).
 *
 * Apple returns the user's name and email ONLY on the first
 * authorization for the app. If anything interrupts the flow between
 * that consent and profile provisioning — the backend is down, the
 * app is killed, the user wanders off — the data is gone for good:
 * later authorizations omit it, and Apple will not return it again.
 * The consent data is therefore persisted on device the moment a
 * first authorization produces it, scoped to the Firebase UID it
 * belongs to, so provisioning can still use it after an interruption.
 *
 * Rules (all pinned by tests in `scripts/test-auth.mjs`):
 *
 * - The storage key embeds the UID; stored data is only ever read
 *   back for that same UID. It is never applied to a different
 *   identity, and it is not shared across accounts on the device.
 * - Saving MERGES: a later authorization that omits the name or the
 *   email does not erase values captured earlier. Only provisioning
 *   (or abandonment) clears them.
 * - Clearing happens when provisioning completes for that UID, and
 *   on sign-out while provisioning is still pending (the user
 *   abandoned the account; keeping their name/email on device for a
 *   session that no longer exists would be wrong).
 * - A private relay address is an ordinary email here: it is stored
 *   and used exactly like any other address.
 *
 * The store is injected (the app wiring passes AsyncStorage, the
 * same mechanism the deletion stage marker uses), so this module is
 * headlessly testable and imports nothing platform-specific.
 */

export interface AppleConsentData {
  email: string | null;
  fullName: string | null;
}

/** The minimal async key/value surface the consent store needs. */
export interface ConsentKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const KEY_PREFIX = "@beerpassport/apple-consent-v1:";

/** The storage key for a Firebase UID's consent data. */
export function appleConsentKey(uid: string): string {
  return `${KEY_PREFIX}${uid}`;
}

function hasAnyData(data: AppleConsentData): boolean {
  return data.email !== null || data.fullName !== null;
}

function parseStored(raw: string | null): AppleConsentData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      email?: unknown;
      fullName?: unknown;
    };
    const data: AppleConsentData = {
      email: typeof parsed.email === "string" ? parsed.email : null,
      fullName: typeof parsed.fullName === "string" ? parsed.fullName : null,
    };
    return hasAnyData(data) ? data : null;
  } catch {
    // A corrupt entry is treated as absent; the next save overwrites
    // it and provisioning falls back to what the identity carries.
    return null;
  }
}

/**
 * Persist first-consent data for `uid`, merging over anything already
 * stored: fields Apple omitted this time keep their stored values.
 * A save with no data at all is a no-op (it must never erase).
 */
export async function saveAppleConsent(
  store: ConsentKeyValueStore,
  uid: string,
  data: AppleConsentData,
): Promise<void> {
  if (!hasAnyData(data)) return;
  const existing = parseStored(await store.getItem(appleConsentKey(uid)));
  const merged: AppleConsentData = {
    email: data.email ?? existing?.email ?? null,
    fullName: data.fullName ?? existing?.fullName ?? null,
  };
  await store.setItem(appleConsentKey(uid), JSON.stringify(merged));
}

/** The stored consent data for `uid`, or null when none is held. */
export async function loadAppleConsent(
  store: ConsentKeyValueStore,
  uid: string,
): Promise<AppleConsentData | null> {
  return parseStored(await store.getItem(appleConsentKey(uid)));
}

/** Drop the stored consent data for `uid` (provisioning done, or abandoned). */
export async function clearAppleConsent(
  store: ConsentKeyValueStore,
  uid: string,
): Promise<void> {
  await store.removeItem(appleConsentKey(uid));
}
