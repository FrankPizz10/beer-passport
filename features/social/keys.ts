export const socialKeys = {
  friendStatus: (uid: string, targetId: number) =>
    ["social", "friendStatus", uid, targetId] as const,
  directory: (uid: string) => ["social", "directory", uid] as const,
  incomingRequests: (uid: string) =>
    ["social", "incomingRequests", uid] as const,
  outgoingRequest: (uid: string, targetId: number) =>
    ["social", "outgoingRequest", uid, targetId] as const,
};
