import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import type { NetworkPartner, NetworkSchool, NetworkSchoolDetail, NetworkStaffContact } from "../application/read-models";
import { ATTENTION } from "../domain/network-health";
import type { NetworkPeriod } from "../domain/network-report";
import type { SchoolStatus } from "../domain/school";
import { networkPartners, unitPartners, unitTopBenefits } from "./network-partner-queries";
import { n, periodStart } from "./network-sql";

/**
 * Read side of the network panel (D94). Runs as the viewer: RLS gives a network admin its own
 * schools only, and the explicit `administered_network_ids()` filter keeps a super admin (who
 * reads every school) to the networks it administers here too. Counts only — never member data.
 */


/** Per-unit counters for the schools matched by `where`: one call for the people counts, one pass for partners. */
function unitStats(where: SQL, period: NetworkPeriod) {
  return sql`
    with s as (
      select id, name, city, state, status, member_limit, plan_id, network_id, created_at from app.schools
       where network_id in (select app.administered_network_ids()) and ${where}
    ),
    -- Counts about people come from a definer function (D99): the network never reads member rows.
    c as (
      select * from app.network_unit_counts(${periodStart(period)},
        -- Waiting time counts from submission, like the moderation queue.
        now() - make_interval(hours => ${ATTENTION.stalePhotoHours}))
    ),
    par as (
      select ps.school_id, count(*) as active_partners
        from app.partnerships ps join app.partners p on p.id = ps.partner_id
       where ps.school_id in (select id from s) and ps.status = 'active' and p.status = 'active'
       group by ps.school_id
    )
    select s.id, s.name, s.city, s.state, s.status, s.member_limit, s.plan_id, s.network_id, s.created_at::text as created_at,
           extract(day from now() - s.created_at)::int as age_days,
           coalesce(c.members, 0) as members, coalesce(c.activated, 0) as activated,
           coalesce(c.students, 0) as students, coalesce(c.employees, 0) as employees,
           coalesce(c.redemptions, 0) as redemptions, coalesce(c.savings, 0)::text as savings,
           coalesce(c.photos_pending, 0) as photos_pending, coalesce(c.stale_photos, 0) as stale_photos,
           coalesce(par.active_partners, 0) as active_partners
      from s
      left join c on c.school_id = s.id
      left join par on par.school_id = s.id
     order by s.name`;
}

const toUnit = (r: Record<string, unknown>): NetworkSchool => ({
  id: String(r.id), name: String(r.name), city: (r.city as string | null) ?? null, state: (r.state as string | null) ?? null,
  status: r.status as SchoolStatus, memberLimit: n(r.member_limit), members: n(r.members), activated: n(r.activated),
  redemptions: n(r.redemptions), savings: String(r.savings ?? "0"), photosPending: n(r.photos_pending),
  stalePhotos: n(r.stale_photos), ageDays: n(r.age_days), activePartners: n(r.active_partners),
});

export async function networkSchools(viewer: SessionIdentity, period: NetworkPeriod = "30d"): Promise<{ networks: string[]; schools: NetworkSchool[]; partners: NetworkPartner[] }> {
  return withUserTransaction(viewer, async (tx) => {
    const [networks, rows, partners] = await Promise.all([
      tx.execute<{ name: string }>(sql`select name from app.networks where id in (select app.administered_network_ids()) order by name`),
      tx.execute<Record<string, unknown>>(unitStats(sql`true`, period)),
      networkPartners(tx, period),
    ]);
    return { networks: networks.map((r) => r.name), schools: rows.map(toUnit), partners };
  });
}

/** One unit of the viewer's networks, or null when it is not one (unknown id, other network). */
export async function networkSchoolDetail(viewer: SessionIdentity, schoolId: string, period: NetworkPeriod = "30d"): Promise<NetworkSchoolDetail | null> {
  return withUserTransaction(viewer, async (tx) => {
    // Partners and benefícios are filtered to the network themselves, so they can go out with the counters.
    const [[r], partners, topBenefits] = await Promise.all([
      tx.execute<Record<string, unknown>>(sql`
        select u.*, p.name as plan_name, nw.name as network_name, st.whatsapp_number as whatsapp
          from (${unitStats(sql`id = ${schoolId}`, period)}) u
          join app.plans p on p.id = u.plan_id
          join app.networks nw on nw.id = u.network_id
          left join app.school_settings st on st.school_id = u.id`),
      unitPartners(tx, schoolId, period),
      unitTopBenefits(tx, schoolId, period),
    ]);
    if (!r) return null;
    // Only after the unit is known to be the viewer's: the function refuses any other school.
    const staff = await tx.execute<{ account_id: string; full_name: string; email: string; role: NetworkStaffContact["role"]; account_status: NetworkStaffContact["accountStatus"] }>(
      sql`select account_id, full_name, email, role, account_status from app.network_school_staff(${schoolId}::uuid)`,
    );
    return {
      ...toUnit(r),
      networkName: String(r.network_name),
      planName: String(r.plan_name),
      createdAt: String(r.created_at),
      whatsapp: (r.whatsapp as string | null) ?? null,
      students: n(r.students),
      employees: n(r.employees),
      staff: staff.map((m) => ({ accountId: m.account_id, fullName: m.full_name, email: m.email, role: m.role, accountStatus: m.account_status })),
      partners,
      topBenefits,
    };
  });
}
