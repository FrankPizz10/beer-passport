export const socialKeys = {
  incomingRequests: (uid: string) =>
    ["social", "incomingRequests", uid] as const,
  outgoingRequest: (uid: string, targetId: number) =>
    ["social", "outgoingRequest", uid, targetId] as const,
};
