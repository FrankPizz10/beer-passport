import { describe, expect, it } from "@jest/globals";
import {
  canViewProfileSections,
  classifyFriendStatus,
  initials,
} from "../../features/social/relationship";
import { friendRequestResult } from "../../api/socialContract";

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
});
