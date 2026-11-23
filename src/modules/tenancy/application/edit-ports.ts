import type { ChangeEntry } from "@/shared/domain/change-history";
import type { EditableSchool, SchoolEditFacts, SchoolEditPlan } from "../domain/school-edit";
import type { TenancyActor } from "./ports";

/** What the school edit form starts with, read as the super admin's session. */
export interface SchoolEditView extends EditableSchool {
  id: string;
  name: string;
  status: string;
  activeMembers: number;
  totalMembers: number;
  plans: Array<{ id: string; name: string; maxMembers: number }>;
  networks: Array<{ id: string; name: string }>;
}

export type SchoolEditOutcome =
  | { changed: string[] }
  | { refusal: Exclude<SchoolEditPlan, { ok: true }> }
  | { conflicts: Record<string, string[]> }
  | "not_found";

export interface SchoolEditStore {
  /**
   * ONE transaction as the super admin's session (RLS): locked read of the school, counts and names,
   * `decide` (pure), update of only the changed columns, and one `support.school_update` audit row.
   */
  edit(request: { schoolId: string; reason: string }, decide: (current: EditableSchool, facts: SchoolEditFacts) => SchoolEditPlan, actor: TenancyActor): Promise<SchoolEditOutcome>;
  view(viewer: { accountId: string }, schoolId: string): Promise<SchoolEditView | null>;
  /** The last 20 support edits and status changes of the school, newest first. */
  history(viewer: { accountId: string }, schoolId: string): Promise<ChangeEntry[]>;
}

export interface SchoolEditDeps {
  edits: SchoolEditStore;
}
