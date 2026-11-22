import { describe, expect, it } from "vitest";
import { alertFor, alertHour } from "@/modules/security/application/alerts";

const now = new Date("2026-11-21T14:35:10.000Z");
const to = ["ops@example.com"];

describe("alert decision (D118)", () => {
  it("alerts for a critical event, any kind, with its readable label", () => {
    const n = alertFor({ kind: "counter.pin_lockout", severity: "critical", path: "/p", message: "m" }, 7, to, now);
    expect(n).toMatchObject({
      dedupeKey: "alert:counter.pin_lockout:2026112114",
      payload: { kind: "alert", to, data: { kind: "counter.pin_lockout", label: "Balcão bloqueado por PIN", severity: "critical", path: "/p", message: "m", digest: "" } },
    });
  });

  it("an unknown kind carries itself as the label", () => {
    expect(alertFor({ kind: "zz.unknown", severity: "critical" }, 1, to, now)?.payload.data.label).toBe("zz.unknown");
  });

  it("alerts for an app.error seen for the first time, not for repeats", () => {
    expect(alertFor({ kind: "app.error", severity: "warning", digest: "d1" }, 1, to, now)?.payload.data.digest).toBe("d1");
    expect(alertFor({ kind: "app.error", severity: "warning", digest: "d1" }, 2, to, now)).toBeNull();
  });

  it("stays quiet for warnings and info that are not new server errors", () => {
    expect(alertFor({ kind: "auth.login_failed", severity: "warning" }, 1, to, now)).toBeNull();
    expect(alertFor({ kind: "rate_limit.login" }, 1, to, now)).toBeNull();
  });

  it("sends nothing without a recipient or with an empty list", () => {
    expect(alertFor({ kind: "app.error", severity: "critical" }, 1, undefined, now)).toBeNull();
    expect(alertFor({ kind: "app.error", severity: "critical" }, 1, [], now)).toBeNull();
  });

  it("sends to every address of the list (a copy, not the caller's array)", () => {
    const list = ["a@example.com", "b@example.com"];
    const n = alertFor({ kind: "app.error", severity: "critical" }, 1, list, now)!;
    expect(n.payload.to).toEqual(list);
    expect(n.payload.to).not.toBe(list);
  });

  it("support.reauth_failed and support.email_desync alert when critical", () => {
    expect(alertFor({ kind: "support.reauth_failed", severity: "critical" }, 1, to, now)?.payload.data.label).toBe("Suporte: senha do admin errada");
    expect(alertFor({ kind: "support.email_desync", severity: "critical" }, 1, to, now)?.payload.data.label).toBe("Suporte: e-mail fora de sincronia");
    expect(alertFor({ kind: "support.reauth_failed", severity: "warning" }, 1, to, now)).toBeNull();
  });

  it("throttles by kind and UTC hour: same key within the hour, new key in the next", () => {
    const a = alertFor({ kind: "app.error" }, 1, to, new Date("2026-11-21T14:00:00Z"));
    const b = alertFor({ kind: "app.error" }, 1, to, new Date("2026-11-21T14:59:59Z"));
    const c = alertFor({ kind: "app.error" }, 1, to, new Date("2026-11-21T15:00:00Z"));
    expect(a?.dedupeKey).toBe(b?.dedupeKey);
    expect(c?.dedupeKey).not.toBe(a?.dedupeKey);
    expect(alertFor({ kind: "app.error" }, 1, to, now)?.dedupeKey).not.toBe(alertFor({ kind: "auth.x", severity: "critical" }, 1, to, now)?.dedupeKey);
    expect(alertHour(now)).toBe("2026112114");
  });
});
