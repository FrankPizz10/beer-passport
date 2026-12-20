export const socialKeys = {
  outgoingRequest: (uid: string, targetId: number) =>
    ["social", "outgoingRequest", uid, targetId] as const,
};
