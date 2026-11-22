import type { CreateSchoolInput, SchoolStatus } from "../domain/school";

export interface TenancyActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

export type CoordinatorAccount = { id: string; status: "invited" | "active" | "suspended" } | null;

export interface TenancyStore {
  /** Field-level problems before any write: taken slug/prefix, unknown plan/network. */
  findConflicts(input: Pick<CreateSchoolInput, "slug" | "memberCodePrefix" | "planId" | "networkId">): Promise<Record<string, string[]>>;
  accountByEmail(email: string): Promise<CoordinatorAccount>;
  /**
   * ONE transaction: school (+ settings, member_limit copied from the plan), coordinator account
   * when new, school_admin assignment, `school.create` audit and the invite in the outbox.
   */
  createSchool(input: CreateSchoolInput, coordinator: { accountId: string; isNew: boolean; needsInvite: boolean }, actor: TenancyActor): Promise<{ schoolId: string } | { conflicts: Record<string, string[]> }>;
  setSchoolStatus(schoolId: string, status: SchoolStatus, reason: string, actor: TenancyActor): Promise<"ok" | "not_found" | "invalid_transition">;
  /** Queues a new invite for a still-invited coordinator of this school. */
  requeueInvite(schoolId: string, accountId: string, actor: TenancyActor): Promise<"queued" | "not_invited">;
  /**
   * The current email of a coordinator of this school who never activated the account.
   * `shared`: the account also holds another role, so its email is not this school's to change.
   */
  invitedCoordinator(schoolId: string, accountId: string): Promise<{ email: string } | "not_invited" | "shared">;
  /**
   * ONE transaction: re-checks the target, sets the new email, retires the pending invites to the
   * old address, queues a new invite and writes the `school.coordinator_email` audit row.
   */
  replaceCoordinatorEmail(schoolId: string, accountId: string, email: string, actor: TenancyActor): Promise<"ok" | "not_invited" | "taken">;
}

export interface AuthUsers {
  /** The Auth user id for this email, creating it UNCONFIRMED (no email sent) when missing. */
  ensureUser(email: string, fullName: string): Promise<string | null>;
  /** Moves an Auth user to a new email (stays unconfirmed). Idempotent for the same email. */
  changeEmail(accountId: string, email: string): Promise<"ok" | "taken" | "invalid" | "error">;
}

export interface OutboxKick {
  /** Delivers queued side effects now (best effort); cron retries the rest. */
  deliverSoon(): void;
}

export interface TenancyDeps {
  store: TenancyStore;
  authUsers: AuthUsers;
  outbox: OutboxKick;
  /** D121: demo mode only accepts @demo.izcool.com.br addresses. */
  demo?: boolean;
}
