import "server-only";
import { sql } from "drizzle-orm";
import type { Transaction } from "@/shared/infrastructure/db/connection";
import type { NetworkPartner, TopBenefit, UnitPartner } from "../application/read-models";
import type { NetworkPeriod } from "../domain/network-report";
import { partnershipState, type PartnershipStatus, type StoreStatus } from "../domain/partnership-state";
import { n, NETWORK_SCHOOL_IDS, periodStart } from "./network-sql";

/**
 * Lojas parceiras on the network panel (D96). Statements for the caller's transaction, so they go
 * out pipelined with the unit's counters. RLS lets the network read its schools' partnerships,
 * stores and benefícios; validations (rows about members) only as counts from
 * app.network_partner_usage (D99). The explicit network filter keeps every statement to it.
 */

/** Every parceria of one unit, active first, then by use in the period. */
export async function unitPartners(tx: Transaction, schoolId: string, period: NetworkPeriod): Promise<UnitPartner[]> {
  const rows = await tx.execute<Record<string, unknown>>(sql`
    with ps as (
      select id, partner_id, status from app.partnerships
       where school_id = ${schoolId} and school_id in ${NETWORK_SCHOOL_IDS}
    ),
    ben as (
      select partnership_id, count(*) as active_benefits from app.benefits
       where partnership_id in (select id from ps) and status = 'active' and approval_status = 'approved'
         and (ends_at is null or ends_at > now())
       group by partnership_id
    ),
    red as (
      select partner_id, sum(redemptions) as redemptions, sum(savings) as savings
        from app.network_partner_usage(${periodStart(period)}) where school_id = ${schoolId}
       group by partner_id
    )
    select p.id, p.trade_name, c.name as category, ps.status as partnership_status, p.status as store_status,
           coalesce(ben.active_benefits, 0) as active_benefits,
           coalesce(red.redemptions, 0) as redemptions, coalesce(red.savings, 0)::text as savings
      from ps
      join app.partners p on p.id = ps.partner_id
      join app.partner_categories c on c.id = p.category_id
      left join ben on ben.partnership_id = ps.id
      left join red on red.partner_id = ps.partner_id
     order by (ps.status = 'active' and p.status = 'active') desc, coalesce(red.redemptions, 0) desc, p.trade_name`);
  return rows.map((r) => ({
    partnerId: String(r.id), tradeName: String(r.trade_name), category: String(r.category),
    state: partnershipState(r.partnership_status as PartnershipStatus, r.store_status as StoreStatus),
    activeBenefits: n(r.active_benefits), redemptions: n(r.redemptions), savings: String(r.savings ?? "0"),
  }));
}

/** The unit's most validated benefícios in the period (top 5). */
export async function unitTopBenefits(tx: Transaction, schoolId: string, period: NetworkPeriod): Promise<TopBenefit[]> {
  const rows = await tx.execute<Record<string, unknown>>(sql`
    select b.id, b.title, p.trade_name, sum(u.redemptions) as redemptions, sum(u.savings)::text as savings
      from app.network_partner_usage(${periodStart(period)}) u
      join app.benefits b on b.id = u.benefit_id
      join app.partners p on p.id = u.partner_id
     where u.school_id = ${schoolId}
     group by b.id, b.title, p.trade_name
     order by sum(u.redemptions) desc, b.title
     limit 5`);
  return rows.map((r) => ({ benefitId: String(r.id), title: String(r.title), tradeName: String(r.trade_name), redemptions: n(r.redemptions), savings: String(r.savings ?? "0") }));
}

/** Stores with an active parceria in the network, most used first (top 10). */
export async function networkPartners(tx: Transaction, period: NetworkPeriod): Promise<NetworkPartner[]> {
  const rows = await tx.execute<Record<string, unknown>>(sql`
    with ps as (
      select partner_id, count(*) as units from app.partnerships
       where school_id in ${NETWORK_SCHOOL_IDS} and status = 'active'
       group by partner_id
    ),
    red as (
      select partner_id, sum(redemptions) as redemptions, sum(savings) as savings
        from app.network_partner_usage(${periodStart(period)})
       group by partner_id
    )
    select p.id, p.trade_name, c.name as category, ps.units,
           coalesce(red.redemptions, 0) as redemptions, coalesce(red.savings, 0)::text as savings
      from ps
      join app.partners p on p.id = ps.partner_id and p.status = 'active'
      join app.partner_categories c on c.id = p.category_id
      left join red on red.partner_id = ps.partner_id
     order by coalesce(red.redemptions, 0) desc, ps.units desc, p.trade_name
     limit 10`);
  return rows.map((r) => ({ partnerId: String(r.id), tradeName: String(r.trade_name), category: String(r.category), units: n(r.units), redemptions: n(r.redemptions), savings: String(r.savings ?? "0") }));
}
