import { describe, expect, it } from "vitest";
import { auditChainStatus } from "@/modules/security/application/audit-chain";

const now = () => new Date("2026-11-23T12:00:00Z");

describe("auditChainStatus", () => {
  it("is intact when the check finds no broken row", async () => {
    const result = await auditChainStatus({ verify: async () => null }, { accountId: "a", isSuperAdmin: true }, now);
    expect(result).toEqual({ success: true, data: { intact: true, brokenAtSeq: null, checkedAt: "2026-11-23T12:00:00.000Z" } });
  });

  it("reports the first broken record", async () => {
    const result = await auditChainStatus({ verify: async () => 42 }, { accountId: "a", isSuperAdmin: true }, now);
    expect(result.success && result.data).toMatchObject({ intact: false, brokenAtSeq: 42 });
  });

  it("never runs the check for anyone but the super admin", async () => {
    let called = false;
    const result = await auditChainStatus({ verify: async () => (called = true) && null }, { accountId: "a", isSuperAdmin: false }, now);
    expect(result.success).toBe(false);
    expect(called).toBe(false);
  });
});
