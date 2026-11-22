import { z } from "zod";
import { DEMO_EMAIL_ONLY, isDemoEmail } from "@/shared/domain/demo";
import { canonicalEmail } from "@/shared/domain/email";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { createSchoolInput, SCHOOL_STATUSES, SCHOOL_TRANSITIONS } from "../domain/school";
import type { TenancyActor, TenancyDeps } from "./ports";

/**
 * US1.1 — a customer goes live in one step. Only the Auth user creation happens outside the
 * transaction, and it is idempotent (an unconfirmed user is reused on retry). The invite email is
 * delivered from the outbox after commit, so a failed school never emails anyone. The operator
 * never sees a link (D71).
 */
export async function createSchool(deps: TenancyDeps, actor: TenancyActor, raw: Record<string, string>): Promise<Result<{ schoolId: string }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = createSchoolInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const input = parsed.data;
  if (deps.demo && !isDemoEmail(input.coordinatorEmail)) return fail("VALIDATION_FAILED", { message: DEMO_EMAIL_ONLY, fields: { coordinatorEmail: [DEMO_EMAIL_ONLY] } }); // D121

  const conflicts = await deps.store.findConflicts(input);
  if (Object.keys(conflicts).length > 0) return fail("CONFLICT", { message: "Alguns dados já estão em uso por outra escola.", fields: conflicts });

  const existing = await deps.store.accountByEmail(input.coordinatorEmail);
  if (existing?.status === "suspended") {
    return fail("VALIDATION_FAILED", { fields: { coordinatorEmail: ["Esta conta está suspensa. Use outro e-mail ou reative a conta."] } });
  }
  const accountId = existing?.id ?? (await deps.authUsers.ensureUser(input.coordinatorEmail, input.coordinatorName));
  if (!accountId) return fail("UNAVAILABLE", { message: "Não foi possível preparar o acesso do coordenador agora. Tente de novo em instantes." });

  const created = await deps.store.createSchool(input, { accountId, isNew: !existing, needsInvite: existing?.status !== "active" }, actor);
  // A concurrent creation can still win the unique slug/prefix race: same field errors as above.
  if ("conflicts" in created) return fail("CONFLICT", { message: "Alguns dados já estão em uso por outra escola.", fields: created.conflicts });
  deps.outbox.deliverSoon();
  return ok(created);
}

const statusInput = z.object({
  schoolId: z.uuid(),
  status: z.enum(SCHOOL_STATUSES),
  reason: z.string().trim().min(3, "Explique o motivo (mínimo 3 caracteres).").max(280),
});

/** Commercial lifecycle (trial → active → suspended/cancelled), audited with a reason. */
export async function changeSchoolStatus(deps: TenancyDeps, actor: TenancyActor, raw: { schoolId: string; status: string; reason: string }): Promise<Result<{ status: string }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = statusInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.setSchoolStatus(parsed.data.schoolId, parsed.data.status, parsed.data.reason, actor);
  if (outcome === "not_found") return fail("NOT_FOUND");
  if (outcome === "invalid_transition") return fail("PRECONDITION_FAILED", { message: "Essa mudança de situação não é permitida." });
  return ok({ status: parsed.data.status });
}

export function allowedTransitions(status: keyof typeof SCHOOL_TRANSITIONS) {
  return SCHOOL_TRANSITIONS[status];
}

const resendInput = z.object({ schoolId: z.uuid(), accountId: z.uuid() });

/** Re-sends the coordinator's invite by email (never shown on screen, D71). */
export async function resendCoordinatorInvite(deps: TenancyDeps, actor: TenancyActor, raw: z.input<typeof resendInput>): Promise<Result<{ queued: true }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = resendInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.requeueInvite(parsed.data.schoolId, parsed.data.accountId, actor);
  if (outcome === "not_invited") return fail("PRECONDITION_FAILED", { message: "Esta pessoa já ativou a conta. Ela pode usar \"Esqueci minha senha\"." });
  deps.outbox.deliverSoon();
  return ok({ queued: true });
}

const correctEmailInput = z.object({
  schoolId: z.uuid(),
  accountId: z.uuid(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Informe um e-mail válido.")),
});

const EMAIL_TAKEN = { fields: { email: ["Este e-mail já pertence a outra conta. Use outro endereço."] } };

/**
 * D113 — fixes a mistyped coordinator email before the account is activated. Auth is moved first
 * (outside the transaction, idempotent, so a retry converges); then one transaction updates the
 * account, retires the old invite and queues a new one. The new invite replaces the Auth token, so
 * a link sent to the wrong address stops working once it is delivered.
 */
export async function correctCoordinatorEmail(deps: TenancyDeps, actor: TenancyActor, raw: z.input<typeof correctEmailInput>): Promise<Result<{ queued: true }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = correctEmailInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const { schoolId, accountId, email } = parsed.data;
  if (deps.demo && !isDemoEmail(email)) return fail("VALIDATION_FAILED", { message: DEMO_EMAIL_ONLY, fields: { email: [DEMO_EMAIL_ONLY] } }); // D121

  const target = await deps.store.invitedCoordinator(schoolId, accountId);
  if (target === "not_invited") return fail("PRECONDITION_FAILED", { message: "Só é possível corrigir o e-mail antes de a pessoa ativar a conta." });
  if (target === "shared") return fail("PRECONDITION_FAILED", { message: "Esta conta também tem acesso em outra escola ou loja. Fale com o suporte técnico para corrigir o e-mail." });
  // D114: the same inbox (Gmail dots / +tag) is the same e-mail.
  if (canonicalEmail(target.email) === canonicalEmail(email)) return fail("VALIDATION_FAILED", { fields: { email: ["É o mesmo e-mail de agora. Para mandar de novo, use Reenviar convite."] } });

  if (await deps.store.accountByEmail(email)) return fail("CONFLICT", EMAIL_TAKEN);
  const moved = await deps.authUsers.changeEmail(accountId, email);
  if (moved === "taken") return fail("CONFLICT", EMAIL_TAKEN);
  if (moved === "invalid") return fail("VALIDATION_FAILED", { fields: { email: ["Informe um e-mail válido."] } });
  if (moved === "error") return fail("UNAVAILABLE", { message: "Não foi possível trocar o e-mail agora. Tente de novo em instantes." });

  let outcome: Awaited<ReturnType<TenancyDeps["store"]["replaceCoordinatorEmail"]>>;
  try {
    outcome = await deps.store.replaceCoordinatorEmail(schoolId, accountId, email, actor);
  } catch (error) {
    await restoreAuthEmail(deps, accountId, target.email);
    throw error;
  }
  if (outcome !== "ok") await restoreAuthEmail(deps, accountId, target.email);
  if (outcome === "taken") return fail("CONFLICT", EMAIL_TAKEN);
  if (outcome === "not_invited") return fail("PRECONDITION_FAILED", { message: "Só é possível corrigir o e-mail antes de a pessoa ativar a conta." });
  deps.outbox.deliverSoon();
  return ok({ queued: true });
}

/**
 * Auth already moved but the app refused: put Auth back so login and app keep agreeing. Best effort:
 * a failure here is logged (codes only) by the Auth adapter and never hides the original failure.
 */
async function restoreAuthEmail(deps: TenancyDeps, accountId: string, previousEmail: string): Promise<void> {
  try {
    await deps.authUsers.changeEmail(accountId, previousEmail);
  } catch {
    // The adapter logs its own failures; an exception must not mask the refusal being reported.
  }
}
