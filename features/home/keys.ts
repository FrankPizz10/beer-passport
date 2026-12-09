/** User-scoped query-key factories for the signed-in home summary. */
export const homeKeys = {
  summary: (uid: string) => ["user", uid, "home", "summary"] as const,
};
