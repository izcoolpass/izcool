import "server-only";
import { sql } from "drizzle-orm";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { ClaimActor, GuardianRequestStore, OwnGuardianRequest } from "../application/guardian-request-ports";
import type { ScopedActor } from "../application/ports";
import { REQUEST_HISTORY_DAYS, type RequestStatus } from "../domain/guardian-request";
import { firstName, type GuardianRelationship } from "../domain/guardianship";
import { approveGuardianRequestSql, cancelGuardianRequestSql, rejectGuardianRequestSql, submitGuardianRequestSql } from "./guardian-request-sql";

/**
 * A request is made by an account that has no right over the student yet, and approving it creates a
 * link no session may create, so these steps run on the privileged connection. The use case already
 * checked the actor and the budget; every statement is scoped to the account or to the actor school
 * (see guardian-request-sql.ts) and the actor is recorded as the audit author.
 */

const context = (actor: { accountId: string; requestIp: string | null }, purpose: string) => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

export const privilegedGuardianRequestStore: GuardianRequestStore = {
  submit: (actor: ClaimActor, input) => withSystemTransaction(context(actor, "guardian request: submit"), (tx) => submitGuardianRequestSql(executorOf(tx), actor, input)),
  cancel: (actor: ClaimActor, id) => withSystemTransaction(context(actor, "guardian request: cancel"), (tx) => cancelGuardianRequestSql(executorOf(tx), actor, id)),
  approve: (actor: ScopedActor, id) => withSystemTransaction(context(actor, "guardian request: approve"), (tx) => approveGuardianRequestSql(executorOf(tx), actor, id)),
  reject: (actor: ScopedActor, id, reason) => withSystemTransaction(context(actor, "guardian request: reject"), (tx) => rejectGuardianRequestSql(executorOf(tx), actor, id, reason)),

  /** Own rows only (the account id is the session's). The child shows by first name: the requester has no right to read the card yet. */
  async listOwn(accountId): Promise<OwnGuardianRequest[]> {
    const rows = await withSystemTransaction({ actorAccountId: accountId, purpose: "guardian request: list own" }, (tx) =>
      tx.execute<{ id: string; full_name: string; school_name: string; relationship: GuardianRelationship; status: RequestStatus; decision_reason: string | null; created_at: string }>(sql`
        select r.id, m.full_name, s.name as school_name, r.relationship, r.status, r.decision_reason, r.created_at::text as created_at
          from app.guardian_requests r
          join app.members m on m.id = r.member_id and m.school_id = r.school_id
          join app.schools s on s.id = r.school_id
         where r.requester_account_id = ${accountId} and r.created_at > now() - make_interval(days => ${REQUEST_HISTORY_DAYS}::int)
         order by r.created_at desc, r.id`),
    );
    return rows.map((r) => ({ id: r.id, childFirstName: firstName(r.full_name), schoolName: r.school_name, relationship: r.relationship, status: r.status, reason: r.decision_reason, createdAt: r.created_at }));
  },
};
