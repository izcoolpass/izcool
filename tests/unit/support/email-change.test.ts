import { describe, expect, it, vi } from "vitest";
import { changeEmailAssisted } from "@/modules/support/application/email-change";
import { ADMIN, makeDeps, NOT_SUPER, REASON, TARGET, TARGET_ID } from "./harness";

const input = { accountId: TARGET_ID, reason: REASON, adminPassword: "senha-do-admin", email: "  Maria.Nova@Outlook.com " };

describe("changeEmailAssisted (D116)", () => {
  it("moves Auth, then the database, then sends the recovery link to the NEW address only", async () => {
    const order: string[] = [];
    const deps = makeDeps({
      auth: {
        setEmail: vi.fn(async () => {
          order.push("auth");
          return "ok" as const;
        }),
        sendRecovery: vi.fn(async () => {
          order.push("recovery");
        }),
      },
      store: {
        changeEmail: vi.fn(async () => {
          order.push("db");
          return "ok" as const;
        }),
      },
    });
    expect(await changeEmailAssisted(deps, ADMIN, input)).toEqual({ success: true, data: { changed: true } });
    expect(order).toEqual(["auth", "db", "recovery"]);
    expect(deps.auth.setEmail).toHaveBeenCalledWith(TARGET_ID, "maria.nova@outlook.com");
    expect(deps.store.changeEmail).toHaveBeenCalledWith(TARGET_ID, "maria.nova@outlook.com", REASON, ADMIN);
    expect(deps.auth.sendRecovery).toHaveBeenCalledOnce();
    expect(deps.auth.sendRecovery).toHaveBeenCalledWith("maria.nova@outlook.com");
    expect(deps.deliverSoon).toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.email_change", metadata: { conta: TARGET_ID } }));
  });

  it("never puts an address in the security event", async () => {
    const deps = makeDeps();
    await changeEmailAssisted(deps, ADMIN, input);
    const serialized = JSON.stringify(vi.mocked(deps.events.record).mock.calls);
    expect(serialized).not.toContain("outlook");
    expect(serialized).not.toContain("gmail");
  });

  it("is forbidden for a non super admin", async () => {
    const deps = makeDeps();
    expect(await changeEmailAssisted(deps, NOT_SUPER, input)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(deps.auth.setEmail).not.toHaveBeenCalled();
  });

  it("refuses a super admin target", async () => {
    const deps = makeDeps({ store: { target: async () => ({ ...TARGET, isSuperAdmin: true }) } });
    expect(await changeEmailAssisted(deps, ADMIN, input)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
    expect(deps.auth.setEmail).not.toHaveBeenCalled();
  });

  it("refuses the same inbox, including a Gmail dot variant", async () => {
    const deps = makeDeps();
    const result = await changeEmailAssisted(deps, ADMIN, { ...input, email: "Mar.ia+x@googlemail.com" });
    expect(result).toMatchObject({ success: false, error: { fields: { email: ["Este já é o e-mail da conta."] } } });
    expect(deps.auth.setEmail).not.toHaveBeenCalled();
  });

  it("refuses an e-mail that belongs to another account, before Auth is touched", async () => {
    const deps = makeDeps({ store: { emailTaken: async () => true } });
    expect(await changeEmailAssisted(deps, ADMIN, input)).toMatchObject({ success: false, error: { code: "CONFLICT", fields: { email: [expect.stringContaining("outra conta")] } } });
    expect(deps.auth.setEmail).not.toHaveBeenCalled();
  });

  it("validates the e-mail and the reason", async () => {
    const deps = makeDeps();
    expect(await changeEmailAssisted(deps, ADMIN, { ...input, email: "nao-e-email" })).toMatchObject({ success: false, error: { fields: { email: expect.any(Array) } } });
    expect(await changeEmailAssisted(deps, ADMIN, { ...input, reason: "curto" })).toMatchObject({ success: false, error: { fields: { reason: expect.any(Array) } } });
    expect(await changeEmailAssisted(deps, ADMIN, { ...input, email: `${"a".repeat(250)}@x.com` })).toMatchObject({ success: false, error: { fields: { email: expect.any(Array) } } });
  });

  it("stops at a wrong admin password without changing anything", async () => {
    const deps = makeDeps({ auth: { confirmPassword: async () => "wrong" } });
    expect(await changeEmailAssisted(deps, ADMIN, input)).toMatchObject({ success: false, error: { fields: { adminPassword: ["Senha incorreta."] } } });
    expect(deps.auth.setEmail).not.toHaveBeenCalled();
  });

  it("maps Auth refusals: taken, invalid, error", async () => {
    expect(await changeEmailAssisted(makeDeps({ auth: { setEmail: async () => "taken" } }), ADMIN, input)).toMatchObject({ success: false, error: { code: "CONFLICT" } });
    expect(await changeEmailAssisted(makeDeps({ auth: { setEmail: async () => "invalid" } }), ADMIN, input)).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    const down = makeDeps({ auth: { setEmail: async () => "error" } });
    expect(await changeEmailAssisted(down, ADMIN, input)).toMatchObject({ success: false, error: { code: "UNAVAILABLE" } });
    expect(down.store.changeEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["taken", "CONFLICT"],
    ["same", "VALIDATION_FAILED"],
    ["not_found", "NOT_FOUND"],
  ] as const)("reverts Auth when the database answers %s", async (outcome, code) => {
    const deps = makeDeps({ store: { changeEmail: async () => outcome } });
    expect(await changeEmailAssisted(deps, ADMIN, input)).toMatchObject({ success: false, error: { code } });
    expect(deps.auth.setEmail).toHaveBeenLastCalledWith(TARGET_ID, TARGET.email);
    expect(deps.auth.sendRecovery).not.toHaveBeenCalled();
  });

  it("reverts Auth and rethrows when the database step fails", async () => {
    const boom = new Error("db down");
    const deps = makeDeps({
      store: {
        changeEmail: async () => {
          throw boom;
        },
      },
    });
    await expect(changeEmailAssisted(deps, ADMIN, input)).rejects.toBe(boom);
    expect(deps.auth.setEmail).toHaveBeenLastCalledWith(TARGET_ID, TARGET.email);
    expect(deps.auth.sendRecovery).not.toHaveBeenCalled();
    expect(deps.events.record).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "support.email_desync" }));
  });

  it("does not hide the database failure when the revert itself throws", async () => {
    const boom = new Error("db down");
    let calls = 0;
    const deps = makeDeps({
      auth: {
        setEmail: async () => {
          calls += 1;
          if (calls > 1) throw new Error("auth down");
          return "ok" as const;
        },
      },
      store: {
        changeEmail: async () => {
          throw boom;
        },
      },
    });
    await expect(changeEmailAssisted(deps, ADMIN, input)).rejects.toBe(boom);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.email_desync", severity: "critical" }));
  });

  it("a revert that answers an error is a critical support.email_desync with the account id only", async () => {
    let calls = 0;
    const deps = makeDeps({
      auth: {
        setEmail: async () => {
          calls += 1;
          return calls === 1 ? ("ok" as const) : ("error" as const);
        },
      },
      store: { changeEmail: async () => "taken" },
    });
    expect(await changeEmailAssisted(deps, ADMIN, input)).toMatchObject({ success: false, error: { code: "CONFLICT" } });
    expect(deps.events.record).toHaveBeenCalledWith({ kind: "support.email_desync", severity: "critical", actorAccountId: ADMIN.accountId, ip: ADMIN.requestIp, metadata: { conta: TARGET_ID } });
    const serialized = JSON.stringify(vi.mocked(deps.events.record).mock.calls);
    expect(serialized).not.toContain("outlook");
    expect(serialized).not.toContain("gmail");
  });

  it("a successful revert raises no desync event", async () => {
    const deps = makeDeps({ store: { changeEmail: async () => "taken" } });
    await changeEmailAssisted(deps, ADMIN, input);
    expect(deps.events.record).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "support.email_desync" }));
  });
});
