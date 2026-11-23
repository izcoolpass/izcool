import { sql } from "drizzle-orm";
import { centsToDecimalString, decimalStringToCents } from "@/shared/domain/money";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { bulletsOf } from "../domain/pricing";
import type { BillingActor, FinanceRow, PlanRecord, PlanWrite, PlatformPrices, PublicPricing } from "../application/ports";

/** SQL of plans and platform prices. Each function runs inside the caller's transaction (audit row included). */

interface PlanRow extends Record<string, unknown> {
  id: string;
  name: string;
  description: string | null;
  price: string;
  max_members: number;
  bullets: string;
  is_public: boolean;
  sort_order: number;
  schools: number;
}

const toPlan = (r: PlanRow): PlanRecord => ({
  id: r.id,
  name: r.name,
  description: r.description,
  monthlyPriceCents: decimalStringToCents(r.price),
  maxMembers: Number(r.max_members),
  bullets: bulletsOf({ bullets: JSON.parse(r.bullets) as unknown }),
  isPublic: r.is_public,
  sortOrder: Number(r.sort_order),
  schools: Number(r.schools),
});

const PLAN_COLUMNS = sql`p.id, p.name, p.description, p.monthly_price::text as price, p.max_members, coalesce(p.features -> 'bullets', '[]'::jsonb)::text as bullets,
  p.is_public, p.sort_order::int as sort_order, (select count(*)::int from app.schools s where s.plan_id = p.id) as schools`;

export async function isSuperAdminSql(tx: SqlExecutor, accountId: string): Promise<boolean> {
  const rows = await tx.execute(sql`
    select 1 from app.role_assignments where account_id = ${accountId}::uuid and role = 'super_admin' and status = 'active' limit 1`);
  return rows.length > 0;
}

export async function plansSql(tx: SqlExecutor): Promise<PlanRecord[]> {
  const rows = await tx.execute<PlanRow>(sql`select ${PLAN_COLUMNS} from app.plans p order by p.sort_order, p.name`);
  return rows.map(toPlan);
}

export async function planSql(tx: SqlExecutor, id: string): Promise<PlanRecord | null> {
  const [row] = await tx.execute<PlanRow>(sql`select ${PLAN_COLUMNS} from app.plans p where p.id = ${id}`);
  return row ? toPlan(row) : null;
}

/** Audit shape of a plan: prices are not personal data, so before/after carry the values. */
const auditShape = (id: string, d: Pick<PlanWrite, "name" | "description" | "monthlyPriceCents" | "maxMembers" | "bullets" | "isPublic" | "sortOrder">) => ({
  id, name: d.name, description: d.description, monthly_price: centsToDecimalString(d.monthlyPriceCents), max_members: d.maxMembers,
  bullets: d.bullets, is_public: d.isPublic, sort_order: d.sortOrder,
});

export async function createPlanSql(tx: SqlExecutor, actor: BillingActor, id: string, d: PlanWrite): Promise<"created" | "exists" | "forbidden"> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return "forbidden";
  const inserted = await tx.execute(sql`
    insert into app.plans (id, name, description, monthly_price, max_members, features, is_public, sort_order)
    values (${id}, ${d.name}, ${d.description}, ${centsToDecimalString(d.monthlyPriceCents)}::numeric, ${d.maxMembers},
            ${JSON.stringify({ bullets: d.bullets })}::text::jsonb, ${d.isPublic}, ${d.sortOrder})
    on conflict (id) do nothing returning id`);
  if (inserted.length === 0) return "exists";
  const after = JSON.stringify(auditShape(id, d));
  await tx.execute(sql`select app.write_audit('plan.created', 'plan', null, null, null, null, ${after}::text::jsonb, null)`);
  return "created";
}

export async function updatePlanSql(tx: SqlExecutor, actor: BillingActor, id: string, d: PlanWrite): Promise<"updated" | "not_found" | "forbidden"> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return "forbidden";
  const [locked] = await tx.execute(sql`select id from app.plans where id = ${id} for update`);
  if (!locked) return "not_found";
  const before = await planSql(tx, id);
  if (!before) return "not_found";
  // Other keys of `features` survive; only `bullets` is replaced. Schools keep their own member_limit.
  await tx.execute(sql`
    update app.plans set name = ${d.name}, description = ${d.description}, monthly_price = ${centsToDecimalString(d.monthlyPriceCents)}::numeric,
           max_members = ${d.maxMembers}, features = (features - 'bullets') || ${JSON.stringify({ bullets: d.bullets })}::text::jsonb,
           is_public = ${d.isPublic}, sort_order = ${d.sortOrder}
     where id = ${id}`);
  const b = JSON.stringify(auditShape(id, before));
  const a = JSON.stringify(auditShape(id, d));
  await tx.execute(sql`select app.write_audit('plan.updated', 'plan', null, null, null, ${b}::text::jsonb, ${a}::text::jsonb, null)`);
  return "updated";
}

interface PricesRow extends Record<string, unknown> {
  show_public_prices: boolean;
  pack_price: string | null;
  free_dependents: number;
  pack_size: number;
}

const toPrices = (r: PricesRow): PlatformPrices => ({
  showPublicPrices: r.show_public_prices,
  dependentPackPriceCents: r.pack_price === null ? null : decimalStringToCents(r.pack_price),
  freeDependents: Number(r.free_dependents),
  packSize: Number(r.pack_size),
});

const DEFAULT_PRICES: PlatformPrices = { showPublicPrices: false, dependentPackPriceCents: null, freeDependents: 2, packSize: 2 };

export async function pricesSql(tx: SqlExecutor, lock = false): Promise<PlatformPrices> {
  const [row] = await tx.execute<PricesRow>(sql`
    select show_public_prices, dependent_pack_price::text as pack_price, free_dependents::int as free_dependents, pack_size::int as pack_size
      from app.platform_prices where id ${lock ? sql`for update` : sql``}`);
  return row ? toPrices(row) : DEFAULT_PRICES;
}

const pricesAudit = (p: PlatformPrices) => ({
  show_public_prices: p.showPublicPrices,
  dependent_pack_price: p.dependentPackPriceCents === null ? null : centsToDecimalString(p.dependentPackPriceCents),
  free_dependents: p.freeDependents,
  pack_size: p.packSize,
});

export async function savePricesSql(tx: SqlExecutor, actor: BillingActor, d: PlatformPrices): Promise<"saved" | "forbidden"> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return "forbidden";
  const before = await pricesSql(tx, true);
  await tx.execute(sql`
    insert into app.platform_prices (id, show_public_prices, dependent_pack_price, free_dependents, pack_size, updated_by)
    values (true, ${d.showPublicPrices}, ${d.dependentPackPriceCents === null ? null : centsToDecimalString(d.dependentPackPriceCents)}::numeric,
            ${d.freeDependents}, ${d.packSize}, ${actor.accountId}::uuid)
    on conflict (id) do update set show_public_prices = excluded.show_public_prices, dependent_pack_price = excluded.dependent_pack_price,
      free_dependents = excluded.free_dependents, pack_size = excluded.pack_size, updated_by = excluded.updated_by`);
  const b = JSON.stringify(pricesAudit(before));
  const a = JSON.stringify(pricesAudit(d));
  await tx.execute(sql`select app.write_audit('platform_prices.updated', 'platform_prices', null, null, null, ${b}::text::jsonb, ${a}::text::jsonb, null)`);
  return "saved";
}

/** One aggregate: schools per plan, ACTIVE schools and active members (members pre-aggregated by school, no per-row lookups). */
export async function financeSql(tx: SqlExecutor): Promise<FinanceRow[]> {
  const rows = await tx.execute<{ id: string; name: string; price: string; schools: number; active_schools: number; members: number }>(sql`
    select p.id, p.name, p.monthly_price::text as price, count(s.id)::int as schools,
           (count(s.id) filter (where s.status = 'active'))::int as active_schools, coalesce(sum(m.active_members), 0)::int as members
      from app.plans p
      left join app.schools s on s.plan_id = p.id
      left join (select school_id, count(*) as active_members from app.members where status = 'active' group by school_id) m on m.school_id = s.id
     group by p.id, p.name, p.monthly_price, p.sort_order
     order by p.sort_order, p.name`);
  return rows.map((r) => ({
    planId: r.id, name: r.name, priceCents: decimalStringToCents(r.price), schools: Number(r.schools),
    activeSchools: Number(r.active_schools), activeMembers: Number(r.members),
  }));
}

/** The marketing site's read: the switch first, then ONLY public columns of public plans. */
export async function publicPricingSql(tx: SqlExecutor): Promise<PublicPricing> {
  const prices = await pricesSql(tx);
  if (!prices.showPublicPrices) return { show: false, plans: [], dependentPack: null };
  const rows = await tx.execute<{ id: string; name: string; description: string | null; price: string; max_members: number; bullets: string }>(sql`
    select id, name, description, monthly_price::text as price, max_members, coalesce(features -> 'bullets', '[]'::jsonb)::text as bullets
      from app.plans where is_public order by sort_order, name`);
  return {
    show: true,
    plans: rows.map((r) => ({
      id: r.id, name: r.name, description: r.description, monthlyPriceCents: decimalStringToCents(r.price), maxMembers: Number(r.max_members),
      bullets: bulletsOf({ bullets: JSON.parse(r.bullets) as unknown }),
    })),
    dependentPack: { freeDependents: prices.freeDependents, packSize: prices.packSize, priceCents: prices.dependentPackPriceCents },
  };
}
