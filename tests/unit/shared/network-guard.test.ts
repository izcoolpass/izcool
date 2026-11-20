import { describe, expect, it } from "vitest";
import { isNetworkFailure, withNetworkGuard } from "@/shared/ui/network-guard";

const ok = { success: true, data: null } as const;

describe("isNetworkFailure", () => {
  it("is true when offline or on a fetch TypeError", () => {
    expect(isNetworkFailure(new Error("boom"), false)).toBe(true);
    expect(isNetworkFailure(new TypeError("Failed to fetch"), true)).toBe(true);
  });
  it("is false for any other error while online", () => {
    expect(isNetworkFailure(new Error("boom"), true)).toBe(false);
  });
});

describe("withNetworkGuard", () => {
  it("passes the action's result through", async () => {
    expect(await withNetworkGuard(async () => ok, "off", () => true)(null, new FormData())).toEqual(ok);
  });
  it("maps a network failure to the message", async () => {
    const guarded = withNetworkGuard(async () => { throw new TypeError("x"); }, "off", () => true);
    expect(await guarded(null, new FormData())).toEqual({ success: false, error: { code: "UNAVAILABLE", message: "off" } });
  });
  it("rethrows a non-network error", async () => {
    const guarded = withNetworkGuard(async () => { throw new Error("server"); }, "off", () => true);
    await expect(guarded(null, new FormData())).rejects.toThrow("server");
  });
});
