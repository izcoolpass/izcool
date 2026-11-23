import type { EditableMember, EditMode, EditPlan, EditRefusal, MemberEditEntry, MemberChanges } from "../domain/member-edit";
import type { MembershipDeps } from "./ports";

/** The super admin acting as support on a member of any school. The school comes from the route, never from the account. */
export interface PlatformActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

/** The locked row an edit decides on: the domain view plus what only the transaction knows. */
export interface StoredMember extends Omit<EditableMember, "cpfMasked"> {
  cpfSealed: string;
  /** A card of the actor's own household (D99): school staff never edit it. */
  own: boolean;
}

/** What the use case answers inside the transaction: the plan, with the CPF already sealed and digested. */
export type EditDecision =
  | { ok: true; plan: Extract<EditPlan, { ok: true }>; cpf: { digest: string; sealed: string } | null }
  | ({ ok: false } & EditRefusal);

export type EditOutcome =
  | { changed: string[] }
  | { refusal: EditRefusal }
  | { conflicts: Record<string, string[]> }
  | "not_found"
  | "own_card";

export interface MemberEditRequest {
  schoolId: string;
  memberId: string;
  kind: "student" | "employee";
  mode: EditMode;
  reason: string | null;
}

export interface MemberEditStore {
  /**
   * ONE transaction as the actor's session (RLS): locked read of the card in this school, `decide`
   * (pure), update of only the changed columns, and the audit row with before and after.
   */
  edit(request: MemberEditRequest, decide: (current: StoredMember) => EditDecision, actor: { accountId: string; requestIp: string | null }): Promise<EditOutcome>;
}

/** The "Alterações" card of one member: the last 20 edits, newest first. */
export interface MemberEditHistory {
  forMember(viewer: { accountId: string }, memberId: string): Promise<MemberEditEntry[]>;
}

export type MemberEditDeps = Pick<MembershipDeps, "store" | "cpf" | "limiter" | "events"> & { edits: MemberEditStore };

export type { MemberChanges };
