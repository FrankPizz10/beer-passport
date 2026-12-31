/** Preserve the originating stack when returning from a social screen. */
export function socialBackLabel(
  routes: readonly { key: string; name: string }[],
  currentKey: string,
): string {
  const previous =
    routes[routes.findIndex((route) => route.key === currentKey) - 1]?.name;
  switch (previous) {
    case "Notifications":
      return "Back to Updates";
    case "Profile":
      return "Back to Profile";
    case "Home":
      return "Back to Home";
    case "Friends":
      return "Back to Friends";
    case "SearchUsers":
      return "Back to Search people";
    default:
      return "Go back";
  }
}
