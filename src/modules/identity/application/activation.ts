import { z } from "zod";
import { RATE_LIMITS, type RateCheck } from "@/modules/security";
import { DEMO_EMAIL_ONLY, isDemoEmail } from "@/shared/domain/demo";
import { parseActivationCode } from "@/shared/domain/activation-code";
import { parseCpf } from "@/shared/domain/cpf";
import { parseBirthDate } from "@/shared/domain/date";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { normalizeEmail } from "../domain/credentials";
import { recentLinkLogin } from "../domain/link-login";
import { padTo, subjectTag, type IdentityDeps, type RequestInfo } from "./deps";
import { throttledMessage } from "./login";
import { LINK_EXPIRED_MESSAGE } from "./passwords";
import { liveLinkSession } from "./session-gate";

const ACTIVATION_FLOOR_MS = 900;
export const ACTIVATION_MISMATCH = "Não encontramos uma carteirinha com esses dados. Confira o código, o CPF e a data de nascimento.";

const startInput = z.object({
  code: z.string().max(20),
  cpf: z.string().max(20),
  birthDate: z.string().max(10),
  email: z.email("Informe um e-mail válido.").max(254),
});

/** Masks an email for the confirmation screen: "ma•••@gmail.com". */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 2)}•••@${domain}`;
}

/**
 * US2.3 — printed code + CPF + birth date. A generic error never says which factor failed. The
 * member is NOT bound here: we only email a link, and binding happens when the owner of that inbox
 * opens it (V08). New emails get an invite (password step); existing accounts get a login link.
 */
export async function startActivation(deps: IdentityDeps, raw: z.input<typeof startInput>, request: RequestInfo, today: string): Promise<Result<{ maskedEmail: string }>> {
  const startedAt = deps.now();
  const parsed = startInput.safeParse({ ...raw, email: normalizeEmail(raw.email ?? "") });
  if (!parsed.success) return failFromZod(parsed.error);
  const code = parseActivationCode(parsed.data.code);
  const cpf = parseCpf(parsed.data.cpf);
  const birthDate = parseBirthDate(parsed.data.birthDate, today);
  const fields: Record<string, string[]> = {};
  if (!code) fields.code = ["O código tem 8 letras e números, como no papel da escola."];
  if (!cpf) fields.cpf = ["Informe um CPF válido."];
  if (!birthDate) fields.birthDate = ["Informe a data no formato dd/mm/aaaa."];
  // D121: only fictitious accounts may exist in the demo, or the nightly reset would refuse the database.
  if (deps.demo && !isDemoEmail(parsed.data.email)) fields.email = [DEMO_EMAIL_ONLY];
  if (!code || !cpf || !birthDate || fields.email) return fail("VALIDATION_FAILED", { fields });

  const checks: RateCheck[] = [{ rule: RATE_LIMITS.activationCpf, key: cpf }];
  if (request.ip) checks.push({ rule: RATE_LIMITS.activationIp, key: request.ip });
  const verdict = await deps.limiter.hit(checks);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.activation", severity: "warning", statusCode: 429, ip: request.ip, path: "/ativar", message: `cpf ${subjectTag(deps, cpf)}` });
    return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });
  }

  const match = await deps.store.matchActivation({ codeDigest: deps.digest(code, "activation_code"), cpfDigest: deps.digest(cpf, "cpf"), birthDate });
  if (!match) {
    await deps.events.record({ kind: "auth.activation_failed", severity: "warning", ip: request.ip, userAgent: request.userAgent, path: "/ativar", message: `cpf ${subjectTag(deps, cpf)}` });
    await padTo(deps, startedAt, ACTIVATION_FLOOR_MS);
    return fail("VALIDATION_FAILED", { message: ACTIVATION_MISMATCH, fields: { _form: [ACTIVATION_MISMATCH] } });
  }

  const email = parsed.data.email;
  const existing = await deps.store.accountByEmail(email);
  if (existing) {
    if (existing.status === "suspended") {
      await deps.events.record({ kind: "auth.activation_blocked", severity: "warning", ip: request.ip, path: "/ativar", message: `conta ${subjectTag(deps, email)} suspensa` });
    } else {
      const claim = await deps.store.createActivationClaim({ accountId: existing.id, email, fullName: match.fullName, match, newAccount: false });
      // A live claim for another card stays; no link goes out for this one, and the answer is unchanged.
      if (claim === "saved") await deps.mailer.sendLoginLink(existing.email);
      else await deps.events.record({ kind: "auth.activation_claim_kept", severity: "warning", ip: request.ip, path: "/ativar", message: `conta ${subjectTag(deps, email)}` });
    }
    return ok({ maskedEmail: maskEmail(email) });
  }

  const invited = await deps.directory.invite(email, match.fullName);
  if (invited.status === "failed") return fail("UNAVAILABLE");
  if (invited.status === "exists") {
    // An Auth user without an app account: never bind blindly; ask for support (logged for the console).
    await deps.events.record({ kind: "auth.activation_orphan_user", severity: "warning", ip: request.ip, path: "/ativar", message: `conta ${subjectTag(deps, email)}` });
    return ok({ maskedEmail: maskEmail(email) });
  }
  await deps.store.createActivationClaim({ accountId: invited.userId, email, fullName: match.fullName, match, newAccount: true });
  return ok({ maskedEmail: maskEmail(email) });
}

/** Existing (active) account opened the login link over a live session: bind the pending card (US2.3, V08, AUTH-7). */
export async function completeActivation(deps: IdentityDeps, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  // A brand-new (invited) account binds its card in the invite step instead.
  const gate = await liveLinkSession(deps, "active", "Conclua primeiro a criação da sua senha pelo link do convite.");
  if (!gate.success) return gate;
  const { claims } = gate.data;
  if (!recentLinkLogin(claims.amr, deps.now() / 1000)) return fail("PRECONDITION_FAILED", { message: LINK_EXPIRED_MESSAGE });
  const outcome = await deps.store.completeActivation(claims.accountId);
  if (outcome !== "bound") {
    return fail("PRECONDITION_FAILED", { message: "Não há ativação pendente para esta conta, ou o código expirou. Peça um novo código à escola." });
  }
  deps.analytics?.track("member_activated", { method: "login_link" });
  await deps.events.record({ kind: "auth.activation_completed", actorAccountId: claims.accountId, ip: request.ip, path: "/ativar/concluir" });
  return ok({ redirectTo: "/escolher-perfil" });
}
