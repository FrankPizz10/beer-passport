import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, jest } from "@jest/globals";
import { createAuthCacheHandler } from "../../api/cacheIsolation";

describe("authenticated account cache isolation", () => {
  it("clears cached account data when logout or an account switch changes the UID", () => {
    const queryClient = new QueryClient();
    const clear = jest.spyOn(queryClient, "clear");
    const cancelQueries = jest.spyOn(queryClient, "cancelQueries");
    const handler = createAuthCacheHandler(queryClient);

    handler.handleAuthChange("user-a");
    expect(clear).not.toHaveBeenCalled();

    handler.handleAuthChange("user-a");
    expect(clear).not.toHaveBeenCalled();

    handler.handleAuthChange("user-b");
    expect(cancelQueries).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);

    handler.handleAuthChange(null);
    expect(cancelQueries).toHaveBeenCalledTimes(2);
    expect(clear).toHaveBeenCalledTimes(2);
  });
});
