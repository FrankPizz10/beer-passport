import { describe, expect, it, jest } from "@jest/globals";
import { QueryClient } from "@tanstack/react-query";
import {
  canViewProfileSections,
  classifyFriendStatus,
  initials,
  resolveFriendRelation,
} from "../../features/social/relationship";
import { friendRequestResult } from "../../api/socialContract";
import {
  getOutgoingRequestState,
  setOutgoingRequestState,
} from "../../features/social/relationshipHooks";

jest.mock("../../api/auth", () => ({ useAuthUid: () => "signed-in-user" }));

describe("Heritage social presentation", () => {
  it("builds initials from the first two username words", () => {
    expect(initials("  frank pizz10 ")).toBe("FP");
    expect(initials("local_jamie")).toBe("LJ");
    expect(initials("solo")).toBe("S");
    expect(initials(" ")).toBe("?");
  });

  it("keeps accepted, pending, and empty relationship results distinct", () => {
    expect(classifyFriendStatus([{ id: 10 }])).toBe("friend");
    expect(classifyFriendStatus([])).toBe("none");
    expect(friendRequestResult(202)).toBe("pending");
    expect(friendRequestResult(200)).toBe("friend");
  });

  it("allows public profile sections only after friendship is confirmed", () => {
    expect(canViewProfileSections("friend")).toBe(true);
    expect(canViewProfileSections("pending")).toBe(false);
    expect(canViewProfileSections("forbidden")).toBe(false);
    expect(canViewProfileSections("none")).toBe(false);
  });

  it("does not interpret an empty friendship response as no pending request for a private target", () => {
    expect(resolveFriendRelation(false, true, "unknown")).toBe("unknown");
    expect(resolveFriendRelation(false, true, "pending")).toBe("pending");
    expect(resolveFriendRelation(false, true, "none")).toBe("none");
    expect(resolveFriendRelation(false, false, "unknown")).toBe("none");
    expect(
      canViewProfileSections(resolveFriendRelation(false, true, "pending")),
    ).toBe(false);
  });

  it("restores pending state after profile remount and clears it after cancellation", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    setOutgoingRequestState(client, "signed-in-user", 42, "pending");
    // A newly mounted profile reads the same identity and target cache key.
    expect(getOutgoingRequestState(client, "signed-in-user", 42)).toBe(
      "pending",
    );
    setOutgoingRequestState(client, "signed-in-user", 42, "none");
    expect(getOutgoingRequestState(client, "signed-in-user", 42)).toBe("none");
    client.clear();
  });
});
