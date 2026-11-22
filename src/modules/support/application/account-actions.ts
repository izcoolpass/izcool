import { z } from "zod";
import { fail, ok, type Result } from "@/shared/kernel/result";
import { adminPasswordSchema, reasonSchema } from "../domain/support";
import { confirmAdmin, openAction, recordSupportEvent } from "./guard";
import type { StatusOutcome, SupportActor, SupportDeps } from "./ports";

const withReason = z.object({ accountId: z.uuid(), reason: reasonSchema });
const withPassword = withReason.extend({ adminPassword: adminPasswordSchema });
// Suspending AND reactivating both ask for the admin's password (owner decision: the safest).
const statusInput = withPassword.extend({ status: z.enum(["active", "suspended"]) });

type Raw = Record<string, unknown>;

/**
 * D117 — sends the normal recovery e-mail to the account's stored address; the link is never shown
 * (D71) and the admin never sets or sees a password. Active accounts only: an invited account
 * gets its invite again, a suspended one first needs to be reactivated.
 */
export async function sendPasswordReset(deps: SupportDeps, actor: SupportActor, raw: Raw): Promise<Result<{ sent: true }>> {
  const opened = await openAction(deps, actor, withPassword, raw);
  if (!opened.success) return opened;
  const { input, target } = opened.data;
  if (target.status === "invited") return fail("PRECONDITION_FAILED", { message: "Esta conta ainda não foi ativada. Use Reenviar convite." });
  if (target.status === "suspended") return fail("PRECONDITION_FAILED", { message: "Esta conta está suspensa. Reative a conta antes de enviar o link." });
  const confirmed = await confirmAdmin(deps, actor, input.adminPassword, "password_reset");
  if (!confirmed.success) return confirmed;

  await deps.store.recordPasswordReset(target.id, input.reason, actor);
  await recordSupportEvent(deps, actor, "password_reset", target.id);
  await deps.auth.sendRecovery(target.email);
  return ok({ sent: true });
}

/**
 * D117 — revokes every session of the account (refresh tokens go with them). Access tokens already
 * issued stay valid until the JWT expires, but the app's guard refuses them: the session is gone.
 * No password: the action only takes access away. The person gets a notice, queued in the same transaction.
 */
export async function signOutEverywhere(deps: SupportDeps, actor: SupportActor, raw: Raw): Promise<Result<{ sessions: number }>> {
  const opened = await openAction(deps, actor, withReason, raw);
  if (!opened.success) return opened;
  const { input, target } = opened.data;
  const { sessions } = await deps.store.signOutEverywhere(target.id, input.reason, actor);
  await recordSupportEvent(deps, actor, "sign_out", target.id, { sessoes: sessions });
  deps.deliverSoon();
  return ok({ sessions });
}

const STATUS_REFUSAL: Record<Exclude<StatusOutcome, "ok">, { code: "PRECONDITION_FAILED" | "NOT_FOUND"; message: string }> = {
  same: { code: "PRECONDITION_FAILED", message: "A conta já está nessa situação." },
  not_found: { code: "NOT_FOUND", message: "Não encontramos esta conta." },
  self: { code: "PRECONDITION_FAILED", message: "Você não pode suspender a própria conta." },
  last_super_admin: { code: "PRECONDITION_FAILED", message: "Esta é a última conta de super admin ativa. Ela não pode ser suspensa." },
  invited: { code: "PRECONDITION_FAILED", message: "Esta conta ainda não foi ativada. Use Reenviar convite." },
};

/** D117 — suspend (also ends every session) or reactivate; both need the admin's password. The person gets a notice (queued with the change). */
export async function setAccountStatus(deps: SupportDeps, actor: SupportActor, raw: Raw): Promise<Result<{ status: "active" | "suspended" }>> {
  const opened = await openAction(deps, actor, statusInput, raw);
  if (!opened.success) return opened;
  const { input, target } = opened.data;
  const suspending = input.status === "suspended";
  if (suspending && target.id === actor.accountId) return fail("PRECONDITION_FAILED", { message: STATUS_REFUSAL.self.message });
  if (target.status === "invited") return fail("PRECONDITION_FAILED", { message: STATUS_REFUSAL.invited.message });
  if (target.status === input.status) return fail("PRECONDITION_FAILED", { message: STATUS_REFUSAL.same.message });
  const confirmed = await confirmAdmin(deps, actor, input.adminPassword, suspending ? "suspend" : "reactivate");
  if (!confirmed.success) return confirmed;

  const outcome = await deps.store.setStatus(target.id, input.status, input.reason, actor);
  if (outcome !== "ok") return fail(STATUS_REFUSAL[outcome].code, { message: STATUS_REFUSAL[outcome].message });
  await recordSupportEvent(deps, actor, suspending ? "suspend" : "reactivate", target.id);
  deps.deliverSoon();
  return ok({ status: input.status });
}

/** D117 — a new invite e-mail for an account that never activated. Delivery is queued, never shown (D71). */
export async function resendInvite(deps: SupportDeps, actor: SupportActor, raw: Raw): Promise<Result<{ queued: true }>> {
  const opened = await openAction(deps, actor, withReason, raw);
  if (!opened.success) return opened;
  const { input, target } = opened.data;
  if (target.status !== "invited") return fail("PRECONDITION_FAILED", { message: "Esta pessoa já ativou a conta. Envie o link de nova senha." });
  const outcome = await deps.store.resendInvite(target.id, input.reason, actor);
  if (outcome === "not_invited") return fail("PRECONDITION_FAILED", { message: "Esta pessoa já ativou a conta. Envie o link de nova senha." });
  await recordSupportEvent(deps, actor, "resend_invite", target.id);
  deps.deliverSoon();
  return ok({ queued: true });
}
