import { describe, expect, it } from "vitest";
import { activationRatio, ATTENTION, unitAlerts, type UnitHealthInput } from "@/modules/tenancy/domain/network-health";
import { partnershipState } from "@/modules/tenancy/domain/partnership-state";

const HEALTHY: UnitHealthInput = { members: 100, memberLimit: 500, activated: 80, stalePhotos: 0, ageDays: 90 };

describe("unitAlerts (D94)", () => {
  it("a healthy unit has no alert", () => {
    expect(unitAlerts(HEALTHY)).toEqual([]);
  });

  it("flags stale photos first, with the count", () => {
    expect(unitAlerts({ ...HEALTHY, stalePhotos: 3 })).toEqual([{ kind: "stale_photos", count: 3 }]);
  });

  it("flags capacity from 90% of the plan's limit", () => {
    expect(unitAlerts({ ...HEALTHY, members: 449, activated: 400 })).toEqual([]);
    expect(unitAlerts({ ...HEALTHY, members: 450, activated: 400 })).toEqual([{ kind: "capacity", members: 450, memberLimit: 500 }]);
    expect(unitAlerts({ ...HEALTHY, memberLimit: 0 })).toEqual([]);
  });

  it("flags low activation only after the grace period", () => {
    const low = { ...HEALTHY, activated: 49 };
    expect(unitAlerts({ ...low, ageDays: ATTENTION.activationGraceDays - 1 })).toEqual([]);
    expect(unitAlerts({ ...low, ageDays: ATTENTION.activationGraceDays })).toEqual([{ kind: "low_activation", ratio: 0.49 }]);
    expect(unitAlerts({ ...HEALTHY, activated: 50 })).toEqual([]);
  });

  it("a unit without cards is not 'low activation'", () => {
    expect(unitAlerts({ ...HEALTHY, members: 0, activated: 0 })).toEqual([]);
  });

  it("orders several alerts by urgency", () => {
    const all = unitAlerts({ members: 95, memberLimit: 100, activated: 10, stalePhotos: 2, ageDays: 60 });
    expect(all.map((a) => a.kind)).toEqual(["stale_photos", "capacity", "low_activation"]);
  });
});

describe("activationRatio", () => {
  it("is 0 without cards", () => {
    expect(activationRatio({ members: 0, activated: 0 })).toBe(0);
    expect(activationRatio({ members: 4, activated: 1 })).toBe(0.25);
  });
});

describe("partnershipState (D96)", () => {
  it("is active only when both the parceria and the store are", () => {
    expect(partnershipState("active", "active")).toBe("active");
    expect(partnershipState("pending", "active")).toBe("waiting_store");
    expect(partnershipState("active", "pending")).toBe("waiting_store");
    expect(partnershipState("paused", "active")).toBe("paused");
    expect(partnershipState("active", "paused")).toBe("paused");
    expect(partnershipState("active", "blocked")).toBe("blocked");
    expect(partnershipState("ended", "blocked")).toBe("ended");
  });
});
