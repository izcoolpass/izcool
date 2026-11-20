import { describe, expect, it } from "vitest";
import { MEMBER_STATUS_CHOICES } from "@/modules/membership/ui/member-status";
import { MEMBER_TRANSITIONS } from "@/modules/membership/domain/member";
import { resolveChoice } from "@/shared/ui/status-choice";

describe("resolveChoice", () => {
  it("keeps unknown choices reversible with a plain label", () => {
    expect(resolveChoice(undefined, "active")).toEqual({ confirmLabel: "Confirmar", destructive: false, irreversible: false });
    expect(resolveChoice({}, "suspended").destructive).toBe(false);
  });

  it("treats irreversible choices as destructive", () => {
    const r = resolveChoice({ x: { confirmLabel: "Encerrar", irreversible: true } }, "x");
    expect(r).toEqual({ confirmLabel: "Encerrar", destructive: true, irreversible: true });
  });

  it("a destructive but reversible choice has no irreversible warning", () => {
    const r = resolveChoice({ s: { confirmLabel: "Suspender escola", destructive: true } }, "s");
    expect(r).toEqual({ confirmLabel: "Suspender escola", destructive: true, irreversible: false });
  });
});

describe("member status choices", () => {
  it("flags exactly the statuses with no way out", () => {
    const terminal = Object.entries(MEMBER_TRANSITIONS.student).filter(([, to]) => to.length === 0).map(([s]) => s);
    for (const s of terminal) if (s !== "dismissed") expect(MEMBER_STATUS_CHOICES[s]?.irreversible).toBe(true);
    expect(MEMBER_STATUS_CHOICES.suspended).toBeUndefined();
    expect(MEMBER_STATUS_CHOICES.active).toBeUndefined();
  });
});
