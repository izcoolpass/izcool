import { describe, expect, it } from "vitest";
import { enrollStep } from "@/modules/mfa/ui/enroll-step";

describe("enrollStep", () => {
  it("starts with the button when nothing happened yet", () => {
    expect(enrollStep({ hasCodes: false, hasQr: false, alreadyActive: false })).toBe("start");
  });

  it("shows the QR step while the first code is being confirmed", () => {
    expect(enrollStep({ hasCodes: false, hasQr: true, alreadyActive: false })).toBe("scan");
  });

  it("keeps the QR step when the server re-renders with the factor already active (the form must finish its work)", () => {
    expect(enrollStep({ hasCodes: false, hasQr: true, alreadyActive: true })).toBe("scan");
  });

  it("shows the recovery codes even though the page now says the factor is active: they would be lost otherwise", () => {
    expect(enrollStep({ hasCodes: true, hasQr: true, alreadyActive: true })).toBe("codes");
  });

  it("a visit to an already active account shows the 'ativa' state, not a new enrollment", () => {
    expect(enrollStep({ hasCodes: false, hasQr: false, alreadyActive: true })).toBe("active");
  });
});
