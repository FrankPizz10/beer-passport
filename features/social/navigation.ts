/** Preserve the originating stack when returning from a social screen. */
export function socialBackLabel(
  routes: readonly { key: string; name: string }[],
  currentKey: string,
): string {
  const previous =
    routes[routes.findIndex((route) => route.key === currentKey) - 1]?.name;
  switch (previous) {
    case "Notifications":
      return "Updates";
    case "Profile":
      return "Profile";
    case "Home":
      return "Home";
    case "Friends":
      return "Friends";
    case "SearchUsers":
      return "Search people";
    default:
      return "Back";
  }
}
