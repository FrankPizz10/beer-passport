/**
 * Deep-link intake adapter (P0.5): the thin wiring between
 * expo-linking and the coordinator. This is the ONLY place inbound
 * URLs are read from the OS:
 *
 * - `getInitialURL()` covers the cold-start link;
 * - `addEventListener("url")` covers warm links while the app runs.
 *
 * Both feed the same coordinator entry point, which dedupes the
 * classic double delivery (initial URL + listener event for the same
 * tap). Intake is mounted ABOVE the version gate in App.tsx so it is
 * alive while the gate blocks and before auth resolves: a link that
 * arrives in those states is parsed, validated, and held by the
 * coordinator instead of being lost with an unmounted provider.
 */
import * as Linking from "expo-linking";
import { deepLinkCoordinator } from "./coordinator";

/** Starts intake; returns the teardown function. */
export function startDeepLinkIntake(): () => void {
  let cancelled = false;
  void Linking.getInitialURL()
    .then((url) => {
      if (!cancelled) deepLinkCoordinator.handleUrl(url, "initial");
    })
    .catch(() => {
      // A failed initial-URL read must never break startup; warm
      // links still flow through the listener.
    });
  const subscription = Linking.addEventListener("url", ({ url }) => {
    deepLinkCoordinator.handleUrl(url, "event");
  });
  return () => {
    cancelled = true;
    subscription.remove();
  };
}
