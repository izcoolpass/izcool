import { z } from "zod";
import { RATE_LIMITS } from "@/modules/security";
import { maskCpf } from "@/shared/domain/cpf";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { failedLines, planImport, type FieldChange, type ImportPlan, type LineWarning } from "../domain/import-plan";
import { REGISTRABLE_KINDS } from "../domain/member";
import { readImport, type ReadOutcome } from "./import-rows";
import type { ImportRequestMeta, MembershipActor, MembershipDeps } from "./ports";
import { throttle } from "./throttle";

export const TOKEN_TTL_MS = 30 * 60 * 1000;
const ROWS_SHOWN = 200;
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

/** One person in the "who will be created / updated" lists. Masked CPF only, nothing else sensitive. */
export interface ImportPerson {
  line: number;
  name: string;
  cpf: string;
  /** Turma and curso (students) or cargo and setor (employees). */
  group: string | null;
  changes: FieldChange[];
}

/** All the problems of one line, so the school fixes the row once. */
export interface ImportErrorLine {
  line: number;
  name: string | null;
  issues: Array<{ field: string | null; message: string }>;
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
  /** Distinct lines with an error (not the number of problems). */
  failed: number;
  activeAfter: number;
  memberLimit: number;
  blocked: ImportPlan["blocked"];
  /** First names of who a full sync would suspend, so the school sees them before applying. */
  suspendedSample: string[];
  errors: ImportErrorLine[];
  errorsTruncated: boolean;
  warnings: LineWarning[];
  warningsTotal: number;
  createdList: ImportPerson[];
  updatedList: ImportPerson[];
  /** True when a list above was cut at 200 rows. */
  listsTruncated: boolean;
}

function groupErrors(errors: ImportPlan["errors"]): ImportErrorLine[] {
  const byLine = new Map<number, ImportErrorLine>();
  for (const e of errors) {
    const entry = byLine.get(e.line) ?? { line: e.line, name: e.name ?? null, issues: [] };
    entry.issues.push({ field: e.field, message: e.message });
    byLine.set(e.line, entry);
  }
  return [...byLine.values()];
}

const joinGroup = (...parts: Array<string | null>) => parts.filter(Boolean).join(" · ") || null;

export function summarize(plan: ImportPlan): ImportSummary {
  const errorLines = groupErrors(plan.errors);
  return {
    total: plan.total, created: plan.creates.length, updated: plan.updates.length,
    suspendedInFile: plan.suspendedInFile.length, suspendedInFileSample: plan.suspendedInFile.slice(0, SUSPENDED_SAMPLE).map((s) => s.fullName),
    suspendedUpdated: plan.suspendedUpdates.length,
    unchanged: plan.unchanged, closed: plan.closed, suspended: plan.suspensions.length, failed: failedLines(plan.errors),
    activeAfter: plan.activeAfter, memberLimit: plan.memberLimit, blocked: plan.blocked,
    suspendedSample: plan.suspensions.slice(0, SUSPENDED_SAMPLE).map((s) => s.fullName),
    errors: errorLines.slice(0, ROWS_SHOWN), errorsTruncated: errorLines.length > ROWS_SHOWN,
    warnings: plan.warnings.slice(0, ROWS_SHOWN), warningsTotal: plan.warnings.length,
    createdList: plan.creates.slice(0, ROWS_SHOWN).map((r) => ({
      line: r.line, name: r.input.fullName, cpf: maskCpf(r.input.cpf), changes: [],
      group: r.input.kind === "student" ? joinGroup(r.input.classGroup, r.input.course) : joinGroup(r.input.jobTitle, r.input.department),
    })),
    updatedList: plan.updates.slice(0, ROWS_SHOWN).map((c) => ({
      line: c.line, name: c.fullName, cpf: c.cpfMasked, changes: c.changes,
      group: c.values.classGroup || c.values.course ? joinGroup(c.values.classGroup, c.values.course) : joinGroup(c.values.jobTitle, c.values.department),
    })),
    listsTruncated: plan.creates.length > ROWS_SHOWN || plan.updates.length > ROWS_SHOWN,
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
  const plan = planImport({ kind: meta.kind, mode: meta.mode, updateSuspended: meta.updateSuspended, total: read.total, rows: read.rows, errors: read.errors, warnings: read.warnings, snapshot });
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
  // The store re-plans without the reading step, so the warnings found there are added back.
  return ok({ summary: summarize({ ...plan, warnings: [...read.warnings, ...plan.warnings].sort((a, b) => a.line - b.line) }), jobId });
}
