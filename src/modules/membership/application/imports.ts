import { z } from "zod";
import { RATE_LIMITS } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { planImport, type ImportPlan } from "../domain/import-plan";
import { REGISTRABLE_KINDS } from "../domain/member";
import { readImport, type ReadOutcome } from "./import-rows";
import type { ImportRequestMeta, MembershipActor, MembershipDeps } from "./ports";
import { throttle } from "./throttle";

export const TOKEN_TTL_MS = 30 * 60 * 1000;
const ERRORS_SHOWN = 200;
const SUSPENDED_SAMPLE = 10;
const IMPORT_RULES = { account: RATE_LIMITS.memberImportAccount, school: RATE_LIMITS.memberImportSchool };

const requestInput = z
  .object({
    kind: z.enum(REGISTRABLE_KINDS, { error: "Escolha alunos ou funcionários." }),
    mode: z.enum(["upsert", "full_sync"], { error: "Escolha como importar." }),
    filename: z.string().trim().max(200).transform((v) => v.replace(/[^\p{L}\p{N} ._()-]+/gu, "_") || "planilha.csv"),
    // Explicit opt-in only: an unchecked box (absent field) means "leave suspended members alone".
    updateSuspended: z.string().transform((v) => v === "on" || v === "true"),
  })
  // D49/US3.3: an employee roster is never synced — a partial file would dismiss the whole staff.
  .refine((r) => r.kind === "student" || r.mode === "upsert", { path: ["mode"], message: "Funcionários só podem ser importados no modo “atualizar e incluir”." });

export interface ImportRequest {
  kind: string;
  mode: string;
  filename: string;
  updateSuspended: string;
  bytes: Uint8Array;
}

export interface ImportSummary {
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  /** Suspended members found in the file: never reactivated; listed for manual review. */
  suspendedInFile: number;
  suspendedInFileSample: string[];
  /** Of those, how many had their data refreshed (only with the explicit opt-in). */
  suspendedUpdated: number;
  closed: number;
  suspended: number;
  failed: number;
  activeAfter: number;
  memberLimit: number;
  blocked: ImportPlan["blocked"];
  /** First names of who a full sync would suspend, so the school sees them before applying. */
  suspendedSample: string[];
  errors: ImportPlan["errors"];
  errorsTruncated: boolean;
}

export function summarize(plan: ImportPlan): ImportSummary {
  return {
    total: plan.total, created: plan.creates.length, updated: plan.updates.length,
    suspendedInFile: plan.suspendedInFile.length, suspendedInFileSample: plan.suspendedInFile.slice(0, SUSPENDED_SAMPLE).map((s) => s.fullName),
    suspendedUpdated: plan.suspendedUpdates.length,
    unchanged: plan.unchanged, closed: plan.closed, suspended: plan.suspensions.length, failed: plan.errors.length,
    activeAfter: plan.activeAfter, memberLimit: plan.memberLimit, blocked: plan.blocked,
    suspendedSample: plan.suspensions.slice(0, SUSPENDED_SAMPLE).map((s) => s.fullName),
    errors: plan.errors.slice(0, ERRORS_SHOWN), errorsTruncated: plan.errors.length > ERRORS_SHOWN,
  };
}

type Prepared =
  | { failure: Result<never> }
  | { schoolId: string; meta: ImportRequestMeta; read: Extract<ReadOutcome, { ok: true }>; fingerprint: string };

async function prepare(deps: MembershipDeps, actor: MembershipActor, request: ImportRequest): Promise<Prepared> {
  const schoolId = actor.schoolId;
  if (!schoolId) return { failure: fail("FORBIDDEN") };
  const parsed = requestInput.safeParse(request);
  if (!parsed.success) return { failure: failFromZod(parsed.error) };
  const limited = await throttle(deps, { ...actor, schoolId }, IMPORT_RULES, "member_import");
  if (limited) return { failure: limited };
  const today = await deps.store.schoolToday(schoolId, actor);
  if (!today) return { failure: fail("FORBIDDEN") };
  const read = readImport(parsed.data.kind, request.bytes, today, (cpf) => deps.cpf.digest(cpf));
  if (!read.ok) return { failure: fail("VALIDATION_FAILED", { message: read.message, fields: { file: [read.message] } }) };
  // Everything that changes what apply would write is bound into the dry-run token.
  const fingerprint = [schoolId, actor.accountId, parsed.data.kind, parsed.data.mode, parsed.data.updateSuspended ? "upd" : "keep", deps.hash(request.bytes)].join("|");
  return { schoolId, meta: { ...parsed.data, total: read.total }, read, fingerprint };
}

/**
 * US3.3 dry run: the full plan (counts, errors per line, who a full sync suspends) and, when it can
 * be applied, a token bound to this exact file, school, account, kind and mode for 30 minutes.
 */
export async function previewImport(deps: MembershipDeps, actor: MembershipActor, request: ImportRequest): Promise<Result<{ summary: ImportSummary; token: string | null }>> {
  const prepared = await prepare(deps, actor, request);
  if ("failure" in prepared) return prepared.failure;
  const { schoolId, meta, read, fingerprint } = prepared;
  const snapshot = await deps.imports.snapshot(schoolId, meta.kind, meta.mode, read.rows, actor);
  const plan = planImport({ kind: meta.kind, mode: meta.mode, updateSuspended: meta.updateSuspended, total: read.total, rows: read.rows, errors: read.errors, snapshot });
  const token = plan.blocked ? null : deps.tokens.sign(`${fingerprint}|${deps.now() + TOKEN_TTL_MS}`);
  return ok({ summary: summarize(plan), token });
}

/**
 * US3.3 apply: only after a dry run of the same file (token), re-planned inside the transaction so
 * a change since the preview can never slip through. Blocked plans write nothing.
 */
export async function applyImport(deps: MembershipDeps, actor: MembershipActor, request: ImportRequest & { token: string }): Promise<Result<{ summary: ImportSummary; jobId: string }>> {
  const prepared = await prepare(deps, actor, request);
  if ("failure" in prepared) return prepared.failure;
  const { schoolId, meta, read, fingerprint } = prepared;

  const signed = deps.tokens.verify(request.token);
  const expiresAt = Number(signed?.slice(signed.lastIndexOf("|") + 1));
  if (!signed || signed.slice(0, signed.lastIndexOf("|")) !== fingerprint || !(expiresAt > deps.now())) {
    return fail("PRECONDITION_FAILED", { message: "Confira a prévia deste arquivo antes de importar. Se você trocou o arquivo ou passou mais de 30 minutos, gere a prévia de novo." });
  }

  const sealed = new Map(read.rows.map((r) => [r.digest, deps.cpf.seal(r.input.cpf)]));
  const { plan, jobId } = await deps.imports.apply(schoolId, meta, read.rows, read.errors, sealed, actor);
  if (!jobId) {
    return fail("PRECONDITION_FAILED", {
      message: plan.blocked === "over_limit" ? "A importação passaria do limite de membros do plano. Nada foi gravado."
        : plan.blocked === "errors_in_full_sync" ? "A sincronização total não roda com erros na planilha. Corrija as linhas e gere a prévia de novo. Nada foi gravado."
        : "Os cadastros mudaram desde a prévia e não há mais nada a importar. Nada foi gravado.",
    });
  }
  return ok({ summary: summarize(plan), jobId });
}
