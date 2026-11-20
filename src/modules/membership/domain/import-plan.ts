import type { MemberInput, MemberStatus, RegistrableKind } from "./member";

/**
 * US3.3 planning, pure: the same function runs for the dry run and again inside the apply
 * transaction (under the import lock), so what the school approved is what happens.
 */

export type ImportMode = "upsert" | "full_sync";

export interface LineError {
  line: number;
  field: string | null;
  message: string;
}

export interface ValidRow {
  line: number;
  digest: string;
  input: MemberInput;
}

/** The current state of a member this file matched by CPF digest. */
export interface ExistingMember {
  id: string;
  kind: RegistrableKind | "dependent";
  status: MemberStatus;
  fullName: string;
  birthDate: string;
  email: string | null;
  phone: string | null;
  validUntil: string | null;
  enrollmentCode: string | null;
  course: string | null;
  classGroup: string | null;
  jobTitle: string | null;
  department: string | null;
}

export interface Snapshot {
  byDigest: ReadonlyMap<string, ExistingMember>;
  /** email → id of the member of this school that already uses it. */
  emailOwners: ReadonlyMap<string, string>;
  /** Active students of the school whose CPF is NOT in the file (full_sync only). */
  missingActive: ReadonlyArray<{ id: string; fullName: string }>;
  activeCount: number;
  memberLimit: number;
}

export type Values = Pick<ExistingMember, "fullName" | "birthDate" | "email" | "phone" | "validUntil" | "enrollmentCode" | "course" | "classGroup" | "jobTitle" | "department">;

export interface MemberChange {
  id: string;
  line: number;
  values: Values;
}

export interface ImportPlan {
  total: number;
  creates: ValidRow[];
  updates: MemberChange[];
  /**
   * Suspended members found in the file. An import NEVER reactivates anyone: reactivation is a
   * manual, audited action. They are listed so the school knows whom to review.
   */
  suspendedInFile: ReadonlyArray<{ id: string; fullName: string; line: number }>;
  /** Their data updates (status untouched) — only when the school explicitly opted in. */
  suspendedUpdates: MemberChange[];
  unchanged: number;
  closed: number;
  suspensions: ReadonlyArray<{ id: string; fullName: string }>;
  errors: LineError[];
  activeAfter: number;
  memberLimit: number;
  /** Why apply must be refused, or null when the plan can be applied. */
  blocked: "over_limit" | "errors_in_full_sync" | "nothing_to_do" | null;
}

const KIND_LABEL = { student: "aluno", employee: "funcionário", dependent: "dependente" } as const;
const CLOSED: readonly MemberStatus[] = ["cancelled", "graduated", "dismissed"];

/** Empty cells never erase data: a value from the file wins only when it is present. */
export function mergeValues(current: ExistingMember, input: MemberInput): Values {
  const pick = <T>(next: T | null | undefined, now: T | null) => (next === null || next === undefined ? now : next);
  return {
    fullName: input.fullName,
    birthDate: input.birthDate,
    email: pick(input.email, current.email),
    phone: pick(input.phone, current.phone),
    validUntil: input.kind === "student" ? pick(input.validUntil, current.validUntil) : null,
    enrollmentCode: input.kind === "student" ? pick(input.enrollmentCode, current.enrollmentCode) : current.enrollmentCode,
    course: input.kind === "student" ? pick(input.course, current.course) : current.course,
    classGroup: input.kind === "student" ? pick(input.classGroup, current.classGroup) : current.classGroup,
    jobTitle: input.kind === "employee" ? pick(input.jobTitle, current.jobTitle) : current.jobTitle,
    department: input.kind === "employee" ? pick(input.department, current.department) : current.department,
  };
}

function sameValues(current: ExistingMember, next: Values): boolean {
  return (Object.keys(next) as Array<keyof Values>).every((k) => current[k] === next[k]);
}

export function planImport(input: {
  kind: RegistrableKind;
  mode: ImportMode;
  /** Opt-in: refresh the data of suspended members found in the file (they stay suspended). */
  updateSuspended: boolean;
  total: number;
  rows: readonly ValidRow[];
  errors: readonly LineError[];
  snapshot: Snapshot;
}): ImportPlan {
  const { kind, mode, rows, snapshot } = input;
  const errors: LineError[] = [...input.errors];
  const creates: ValidRow[] = [];
  const updates: MemberChange[] = [];
  const suspendedInFile: Array<{ id: string; fullName: string; line: number }> = [];
  const suspendedUpdates: MemberChange[] = [];
  let unchanged = 0;
  let closed = 0;

  for (const row of rows) {
    const current = snapshot.byDigest.get(row.digest);
    const owner = row.input.email ? snapshot.emailOwners.get(row.input.email) : undefined;
    if (owner !== undefined && owner !== current?.id) {
      errors.push({ line: row.line, field: "email", message: "Este e-mail já é usado por outro membro desta escola." });
      continue;
    }
    if (!current) {
      creates.push(row);
      continue;
    }
    if (current.kind !== kind) {
      // D49: a role conflict is rejected, never converted.
      errors.push({ line: row.line, field: "cpf", message: `Este CPF já está cadastrado como ${KIND_LABEL[current.kind]} nesta escola.` });
      continue;
    }
    if (CLOSED.includes(current.status)) {
      closed += 1; // closed links are never reopened by an import
      continue;
    }
    const values = mergeValues(current, row.input);
    if (current.status === "suspended") {
      suspendedInFile.push({ id: current.id, fullName: current.fullName, line: row.line });
      if (input.updateSuspended && !sameValues(current, values)) suspendedUpdates.push({ id: current.id, line: row.line, values });
    } else if (sameValues(current, values)) unchanged += 1;
    else updates.push({ id: current.id, line: row.line, values });
  }

  const suspensions = mode === "full_sync" && kind === "student" ? snapshot.missingActive : [];
  const activeAfter = snapshot.activeCount - suspensions.length + creates.length;
  errors.sort((a, b) => a.line - b.line);
  const changes = creates.length + updates.length + suspendedUpdates.length + suspensions.length;
  const blocked = mode === "full_sync" && errors.length > 0 ? "errors_in_full_sync"
    : activeAfter > snapshot.memberLimit && creates.length > 0 ? "over_limit"
    : changes === 0 ? "nothing_to_do"
    : null;

  return { total: input.total, creates, updates, suspendedInFile, suspendedUpdates, unchanged, closed, suspensions, errors, activeAfter, memberLimit: snapshot.memberLimit, blocked };
}
