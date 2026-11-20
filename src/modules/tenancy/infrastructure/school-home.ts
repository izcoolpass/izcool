import "server-only";
import { sql } from "drizzle-orm";
import type { Actor } from "@/modules/identity";
import { executorOf, type SqlExecutor } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { SchoolOnboardingFacts } from "../domain/school-onboarding";
import { settingsActor } from "./wiring";

/** The school's own numbers on its home: first-step facts plus the last 30 days of use. Counts only. */
export interface SchoolHomeFacts extends SchoolOnboardingFacts {
  /** Active cards. */
  activeMembers: number;
  /** Approved uses at the counter in the last 30 days. */
  uses30d: number;
  /** What members saved in those uses, as a decimal string ("12.50"). */
  savings30d: string;
}

const EMPTY: SchoolHomeFacts = { hasLogo: false, registered: 0, activeMembers: 0, activated: 0, activePartners: 0, approvedPhoto: false, uses30d: 0, savings30d: "0" };

/**
 * One statement, as the caller's session: RLS gives staff their own school only, so another
 * school's id yields the empty answer. The 30-day window is resolved in SQL (never a JS timestamp).
 */
export async function schoolHomeSql(tx: SqlExecutor, schoolId: string): Promise<SchoolHomeFacts> {
  const [r] = await tx.execute<{
    has_logo: boolean | null; registered: number; active_members: number; activated: number;
    active_partners: number; approved_photo: boolean; uses_30d: number; savings_30d: string;
  }>(sql`
    select (select ss.logo_path is not null from app.school_settings ss where ss.school_id = ${schoolId}) as has_logo,
           m.registered, m.active_members, m.activated,
           (select count(*)::int from app.partnerships ps join app.partners p on p.id = ps.partner_id
             where ps.school_id = ${schoolId} and ps.status = 'active' and p.status = 'active') as active_partners,
           -- Through the school's members: member_photos has no index by school outside the pending queue.
           exists (select 1 from app.members pm join app.member_photos ph on ph.member_id = pm.id
                    where pm.school_id = ${schoolId} and ph.school_id = pm.school_id and ph.status = 'approved') as approved_photo,
           u.uses_30d, u.savings_30d
      from (select count(*)::int as registered,
                   count(*) filter (where status = 'active')::int as active_members,
                   count(*) filter (where status = 'active' and account_id is not null)::int as activated
              from app.members where school_id = ${schoolId}) m,
           (select count(*)::int as uses_30d, coalesce(sum(saved_amount), 0)::text as savings_30d
              from app.redemptions
             where school_id = ${schoolId} and status = 'approved' and created_at >= now() - interval '30 days') u`);
  if (!r) return EMPTY;
  return {
    hasLogo: r.has_logo === true, registered: Number(r.registered), activeMembers: Number(r.active_members), activated: Number(r.activated),
    activePartners: Number(r.active_partners), approvedPhoto: r.approved_photo === true, uses30d: Number(r.uses_30d), savings30d: String(r.savings_30d ?? "0"),
  };
}

/** The home of the ACTIVE school profile: the school comes from the actor, never from input. Null for any other profile. */
export async function schoolHome(actor: Actor): Promise<SchoolHomeFacts | null> {
  const { accountId, schoolId } = settingsActor(actor);
  if (!schoolId) return null;
  return withUserTransaction({ accountId }, (tx) => schoolHomeSql(executorOf(tx), schoolId));
}
